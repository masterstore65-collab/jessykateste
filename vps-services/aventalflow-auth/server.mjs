import http from 'node:http';
import crypto from 'node:crypto';
import pg from 'pg';

const { Pool } = pg;

const PORT = Number(process.env.PORT || 8002);
const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_ME_JWT_SECRET';
const DB_URL = process.env.DATABASE_URL || 'postgres://user:password@127.0.0.1:5432/aventalflow_db';

const pool = new Pool({ connectionString: DB_URL });

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signJwt(payload, expiresInSec = 60 * 60 * 24 * 7) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64url(JSON.stringify({ ...payload, iat: now, exp: now + expiresInSec }));
  const sig = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

function verifyJwt(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', JWT_SECRET)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');
    if (sig !== expected) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

function readJson(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => { data += c; });
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch { resolve({}); }
    });
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

function formatSupabaseUser(u) {
  return {
    id: u.id,
    aud: 'authenticated',
    role: 'authenticated',
    email: u.email,
    email_confirmed_at: u.created_at,
    created_at: u.created_at,
    updated_at: u.updated_at,
    user_metadata: u.raw_user_meta_data || {},
    app_metadata: { provider: 'email', providers: ['email'] },
  };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  try {
    // 1. AUTH: LOGIN / REFRESH TOKEN
    if (pathname === '/auth/v1/token' && req.method === 'POST') {
      const grantType = url.searchParams.get('grant_type') || 'password';
      const body = await readJson(req);

      if (grantType === 'password') {
        const { email, password } = body;
        if (!email || !password) {
          return sendJson(res, 400, { error: 'invalid_grant', error_description: 'E-mail e senha são obrigatórios' });
        }

        const { rows } = await pool.query(
          `SELECT * FROM auth.users WHERE LOWER(email) = LOWER($1) AND encrypted_password = crypt($2, encrypted_password)`,
          [email.trim(), password]
        );

        if (rows.length === 0) {
          return sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
        }

        const u = rows[0];
        const accessToken = signJwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated' });
        const refreshToken = signJwt({ sub: u.id, type: 'refresh' }, 60 * 60 * 24 * 30);

        return sendJson(res, 200, {
          access_token: accessToken,
          token_type: 'bearer',
          expires_in: 604800,
          expires_at: Math.floor(Date.now() / 1000) + 604800,
          refresh_token: refreshToken,
          user: formatSupabaseUser(u),
        });
      }

      if (grantType === 'refresh_token') {
        const payload = verifyJwt(body.refresh_token || '');
        if (!payload?.sub) {
          return sendJson(res, 401, { error: 'invalid_grant', error_description: 'Invalid refresh token' });
        }
        const { rows } = await pool.query(`SELECT * FROM auth.users WHERE id = $1`, [payload.sub]);
        if (rows.length === 0) return sendJson(res, 401, { error: 'invalid_grant' });

        const u = rows[0];
        const accessToken = signJwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated' });
        const refreshToken = signJwt({ sub: u.id, type: 'refresh' }, 60 * 60 * 24 * 30);
        return sendJson(res, 200, {
          access_token: accessToken,
          token_type: 'bearer',
          expires_in: 604800,
          expires_at: Math.floor(Date.now() / 1000) + 604800,
          refresh_token: refreshToken,
          user: formatSupabaseUser(u),
        });
      }
    }

    // 2. AUTH: GET USER
    if (pathname === '/auth/v1/user' && req.method === 'GET') {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.replace(/^Bearer\s+/i, '');
      const payload = verifyJwt(token);
      if (!payload?.sub) return sendJson(res, 401, { message: 'Invalid JWT' });

      const { rows } = await pool.query(`SELECT * FROM auth.users WHERE id = $1`, [payload.sub]);
      if (rows.length === 0) return sendJson(res, 404, { message: 'User not found' });

      return sendJson(res, 200, formatSupabaseUser(rows[0]));
    }

    // 3. AUTH: SIGNUP
    if (pathname === '/auth/v1/signup' && req.method === 'POST') {
      const body = await readJson(req);
      const { email, password, data } = body;
      if (!email || !password) return sendJson(res, 400, { message: 'Email and password required' });

      const { rows } = await pool.query(
        `INSERT INTO auth.users (email, encrypted_password, raw_user_meta_data)
         VALUES ($1, crypt($2, gen_salt('bf')), $3::jsonb)
         RETURNING *`,
        [email.trim().toLowerCase(), password, JSON.stringify(data || {})]
      );
      const u = rows[0];
      await pool.query(
        `INSERT INTO public.profiles (id, nome, telefone) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`,
        [u.id, data?.nome || email.split('@')[0], data?.telefone || null]
      );

      const accessToken = signJwt({ sub: u.id, email: u.email, role: 'authenticated', aud: 'authenticated' });
      const refreshToken = signJwt({ sub: u.id, type: 'refresh' }, 60 * 60 * 24 * 30);

      return sendJson(res, 200, {
        access_token: accessToken,
        token_type: 'bearer',
        expires_in: 604800,
        refresh_token: refreshToken,
        user: formatSupabaseUser(u),
      });
    }

    // 4. AUTH: LOGOUT
    if (pathname === '/auth/v1/logout' && req.method === 'POST') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*' });
      return res.end();
    }

    // 5. EDGE FUNCTION: criar-funcionario
    if (pathname === '/functions/v1/criar-funcionario' && req.method === 'POST') {
      const authHeader = req.headers.authorization || '';
      const payload = verifyJwt(authHeader.replace(/^Bearer\s+/i, ''));
      if (!payload?.sub) return sendJson(res, 401, { success: false, error: 'Não autorizado' });

      const body = await readJson(req);
      const { email, password, senha, nome, role, telefone, pix_chave, endereco, bairro_id, encarregada_id, codigo, data_nascimento } = body;
      const finalPass = password || senha || '123456';
      const cleanPhone = String(telefone || '').replace(/\D/g, '');
      const finalEmail = (email && String(email).trim())
        ? String(email).trim().toLowerCase()
        : cleanPhone
        ? `func_${cleanPhone}@internal.local`
        : '';

      if (!finalEmail || !nome || !role) {
        return sendJson(res, 400, { success: false, error: 'Informe nome, telefone (ou email) e função' });
      }

      const { rows } = await pool.query(
        `INSERT INTO auth.users (email, encrypted_password, raw_user_meta_data)
         VALUES ($1, crypt($2, gen_salt('bf')), $3::jsonb)
         RETURNING id`,
        [finalEmail, finalPass, JSON.stringify({ nome })]
      );
      const newUserId = rows[0].id;

      // Extrair Bairro e Cidade automaticamente do endereço (ViaCEP: "Rua, num, Bairro, Cidade - UF, CEP")
      let resolvedBairroId = bairro_id || null;
      if (!resolvedBairroId && endereco) {
        const parts = String(endereco).split(',').map((s) => s.trim()).filter(Boolean);
        // Se tem complemento no meio ou não, cidade costuma ser a parte com " - UF"
        const cidadeUfPart = parts.find((p) => /\s-\s[A-Z]{2}$/.test(p));
        const cidadeUfIdx = cidadeUfPart ? parts.indexOf(cidadeUfPart) : -1;
        const extractedCidade = cidadeUfPart ? cidadeUfPart.replace(/\s-\s[A-Z]{2}$/, '').trim() : null;
        const extractedBairro = cidadeUfIdx >= 1 ? parts[cidadeUfIdx - 1] : parts[2] || null;

        if (extractedBairro) {
          const { rows: existingBairro } = await pool.query(
            `SELECT id, cidade FROM public.bairros WHERE LOWER(TRIM(nome)) = LOWER(TRIM($1)) LIMIT 1`,
            [extractedBairro]
          );
          if (existingBairro.length > 0) {
            resolvedBairroId = existingBairro[0].id;
            if (extractedCidade && (!existingBairro[0].cidade || existingBairro[0].cidade === 'Não informada')) {
              await pool.query(`UPDATE public.bairros SET cidade = $1 WHERE id = $2`, [extractedCidade, resolvedBairroId]);
            }
          } else {
            const { rows: newBairro } = await pool.query(
              `INSERT INTO public.bairros (nome, cidade, ativo) VALUES ($1, $2, true) RETURNING id`,
              [extractedBairro, extractedCidade || 'Não informada']
            );
            resolvedBairroId = newBairro[0].id;
          }
        }
      }

      await pool.query(
        `INSERT INTO public.profiles (id, nome, telefone, pix_chave, endereco, bairro_id, codigo, data_nascimento)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (id) DO UPDATE SET nome = EXCLUDED.nome, telefone = EXCLUDED.telefone, pix_chave = EXCLUDED.pix_chave, endereco = EXCLUDED.endereco, bairro_id = EXCLUDED.bairro_id, codigo = EXCLUDED.codigo, data_nascimento = EXCLUDED.data_nascimento`,
        [newUserId, nome, telefone || null, pix_chave || null, endereco || null, resolvedBairroId, codigo || null, data_nascimento || null]
      );

      await pool.query(
        `INSERT INTO public.user_roles (user_id, role) VALUES ($1, $2::public.user_role)`,
        [newUserId, role]
      );

      if (encarregada_id) {
        await pool.query(
          `INSERT INTO public.equipes (encarregada_id, membro_id) VALUES ($1, $2)`,
          [encarregada_id, newUserId]
        );
      }

      // Enviar boas-vindas com dados de acesso, função e link pelo WhatsApp (Baileys)
      let whatsappSent = false;
      if (cleanPhone.length >= 10) {
        const roleLabels = {
          admin: 'Administrador',
          encarregada: 'Encarregada',
          costureira: 'Costureira',
          funcionaria_dobra: 'Funcionária de Dobra e Embalagem',
          motorista: 'Motorista',
        };
        const roleLabel = roleLabels[role] || role;
        const origin = req.headers.origin || `http://${req.headers.host || '143.95.186.74:8085'}`;
        const accessUrl = `${origin.replace(/\/$/, '')}/auth`;
        const loginDisplay = cleanPhone || finalEmail;
        const firstName = String(nome).trim().split(' ')[0];

        const welcomeMsg =
          `👋 Olá, *${firstName}*! Seu cadastro no sistema *Avental Flow* foi realizado com sucesso.\n\n` +
          `🪪 *Função:* ${roleLabel}\n` +
          `🔗 *Link de acesso:* ${accessUrl}\n` +
          `📱 *Login:* ${loginDisplay}\n` +
          `🔑 *Senha:* ${finalPass}\n\n` +
          (['costureira', 'funcionaria_dobra'].includes(role)
            ? `💡 _Dica: se preferir, você também pode enviar *oi* aqui mesmo neste WhatsApp para lançar sua produção ou consultar seus ganhos!_`
            : `Qualquer dúvida, fale com a administração.`);

        try {
          const waResp = await fetch('http://127.0.0.1:3003/whatsapp/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: cleanPhone, message: welcomeMsg }),
          });
          whatsappSent = waResp.ok;
        } catch (waErr) {
          console.warn('[WhatsApp Boas-Vindas] Falha ao enviar:', waErr.message);
        }
      }

      return sendJson(res, 200, {
        success: true,
        user_id: newUserId,
        whatsapp_sent: whatsappSent,
        message: whatsappSent
          ? `${nome} cadastrado(a) e dados de acesso enviados no WhatsApp!`
          : `${nome} cadastrado(a) com sucesso! (WhatsApp não conectado para envio automático)`,
      });
    }

    // 6. EDGE FUNCTION: buscar-cep (ViaCEP gratuito, sem chave de API)
    if (pathname === '/functions/v1/buscar-cep' && req.method === 'POST') {
      const body = await readJson(req);
      const cep = String(body.cep || '').replace(/\D/g, '');
      if (cep.length !== 8) return sendJson(res, 400, { error: 'CEP inválido' });
      const resp = await fetch(`https://viacep.com.br/ws/${cep}/json/`);
      const data = await resp.json();
      if (data.erro) {
        return sendJson(res, 200, { error: 'CEP não encontrado' });
      }
      return sendJson(res, 200, {
        cep: data.cep || cep,
        logradouro: data.logradouro || '',
        complemento: data.complemento || '',
        bairro: data.bairro || '',
        cidade: data.localidade || '',
        estado: data.uf || '',
      });
    }

    return sendJson(res, 404, { error: 'Rota não encontrada: ' + pathname });
  } catch (err) {
    console.error('[Auth/Fn Error]', err);
    return sendJson(res, 500, { error: err.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Avental Flow Auth & Functions gateway listening on 127.0.0.1:${PORT}`);
});
