import http from 'node:http';
import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode';
import pino from 'pino';
import pg from 'pg';

const { Pool } = pg;
const PORT = Number(process.env.PORT || 3003);
const AUTH_DIR = process.env.AUTH_DIR || '/opt/aventalflow-whatsapp/auth_info';
const DB_URL = process.env.DATABASE_URL || 'postgres://user:password@127.0.0.1:5432/aventalflow_db';

const pool = new Pool({ connectionString: DB_URL });
const logger = pino({ level: 'silent' });

let sock = null;
let connectionState = 'disconnected'; // disconnected | qr | connecting | connected
let currentQrDataUrl = null;
let connectedPhone = null;
let currentWaVersion = null;
let lastError = null;

// Sessão simples em memória por número para lançamento de produção
const chatSessions = new Map();

function normalizePhoneDigits(phone) {
  return String(phone || '').replace(/\D/g, '');
}

function toWaJid(phone) {
  let digits = normalizePhoneDigits(phone);
  if (!digits) return null;
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits;
  }
  return `${digits}@s.whatsapp.net`;
}

async function findEmployeeByPhone(rawPhone) {
  const digits = normalizePhoneDigits(rawPhone);
  const last8 = digits.slice(-8);
  if (!last8) return null;

  const { rows } = await pool.query(
    `SELECT p.id, p.nome, p.telefone, p.pix_chave, r.role
     FROM public.profiles p
     LEFT JOIN public.user_roles r ON r.user_id = p.id
     WHERE regexp_replace(COALESCE(p.telefone, ''), '\\D', '', 'g') LIKE '%' || $1
     LIMIT 1`,
    [last8]
  );
  return rows[0] || null;
}

async function handleIncomingBotMessage(jid, text) {
  if (!jid || jid.endsWith('@g.us') || jid === 'status@broadcast') return;
  const senderPhone = jid.split('@')[0];
  const msg = (text || '').trim();
  const lower = msg.toLowerCase();

  const employee = await findEmployeeByPhone(senderPhone);
  if (!employee) {
    // Ignora números não cadastrados para não responder conversas pessoais
    return;
  }

  const firstName = (employee.nome || 'Colega').split(' ')[0];
  const session = chatSessions.get(senderPhone) || { step: 'IDLE', data: {} };

  if (['menu', 'oi', 'olá', 'ola', 'inicio', 'início', 'cancelar', 'sair'].includes(lower)) {
    chatSessions.set(senderPhone, { step: 'MENU', data: {} });
    const stageText =
      employee.role === 'funcionaria_dobra'
        ? 'Dobra e Embalagem'
        : employee.role === 'costureira'
        ? 'Costura'
        : employee.role || 'Equipe';

    await sendWhatsAppText(
      jid,
      `Olá, *${firstName}*! 👋 (*${stageText}*)\n\n` +
        `O que você deseja fazer?\n\n` +
        `*1.* Lançar produção de hoje\n` +
        `*2.* Consultar meus ganhos (pendentes e pagos)\n\n` +
        `_Responda apenas com o número *1* ou *2*._`
    );
    return;
  }

  if (session.step === 'MENU') {
    if (msg === '1') {
      if (!['costureira', 'funcionaria_dobra'].includes(employee.role)) {
        chatSessions.delete(senderPhone);
        await sendWhatsAppText(jid, `Seu perfil (${employee.role || 'sem função'}) não lança produção por aqui. Use o painel web.`);
        return;
      }

      const [{ rows: modelos }, { rows: lotes }] = await Promise.all([
        pool.query(`SELECT id, nome, valor_costura, valor_dobra FROM public.modelos_avental WHERE ativo = true ORDER BY nome`),
        pool.query(`SELECT id, numero, semana, ano, descricao FROM public.lotes WHERE status = 'aberto' ORDER BY numero DESC LIMIT 5`),
      ]);

      if (modelos.length === 0) {
        chatSessions.delete(senderPhone);
        await sendWhatsAppText(jid, 'Nenhum modelo ativo cadastrado no momento. Fale com a administração.');
        return;
      }

      chatSessions.set(senderPhone, {
        step: 'CHOOSE_MODEL',
        data: { modelos, loteId: lotes[0]?.id || null, loteLabel: lotes[0]?.descricao || (lotes[0] ? `Lote #${lotes[0].numero}` : 'Sem lote') },
      });

      const lista = modelos.map((m, i) => `*${i + 1}.* ${m.nome}`).join('\n');
      await sendWhatsAppText(
        jid,
        `📦 *Lançamento de Produção*\n` +
          `Bobina/Lote atual: *${lotes[0]?.descricao || (lotes[0] ? `Lote #${lotes[0].numero}` : 'Avulso')}*\n\n` +
          `Escolha o modelo digitando o número:\n\n${lista}`
      );
      return;
    }

    if (msg === '2') {
      const table = employee.role === 'funcionaria_dobra' ? 'producao_dobra' : 'producao_costura';
      const userCol = employee.role === 'funcionaria_dobra' ? 'funcionaria_id' : 'costureira_id';
      const rateCol = employee.role === 'funcionaria_dobra' ? 'valor_dobra' : 'valor_costura';

      const { rows: prodRows } = await pool.query(
        `SELECT COALESCE(SUM(p.quantidade), 0) as total_pecas,
                COALESCE(SUM(p.quantidade * m.${rateCol}), 0) as total_valor
         FROM public.${table} p
         JOIN public.modelos_avental m ON m.id = p.modelo_id
         WHERE p.${userCol} = $1
           AND date_trunc('month', p.data::date) = date_trunc('month', CURRENT_DATE)`,
        [employee.id]
      );

      const { rows: pagRows } = await pool.query(
        `SELECT status, COALESCE(SUM(valor_total), 0) as total
         FROM public.pagamentos
         WHERE funcionario_id = $1
         GROUP BY status`,
        [employee.id]
      );

      const pago = pagRows.find((r) => r.status === 'pago')?.total || 0;
      const pendente = pagRows.find((r) => r.status === 'pendente')?.total || 0;

      chatSessions.delete(senderPhone);
      await sendWhatsAppText(
        jid,
        `💰 *Resumo Financeiro — ${firstName}*\n\n` +
          `• Produzido no mês: *${Number(prodRows[0]?.total_pecas || 0).toLocaleString('pt-BR')} peças*\n` +
          `• Valor bruto do mês: *R$ ${Number(prodRows[0]?.total_valor || 0).toFixed(2)}*\n` +
          `• Pagamentos Pendentes: *R$ ${Number(pendente).toFixed(2)}*\n` +
          `• Total Já Pago (PIX): *R$ ${Number(pago).toFixed(2)}*\n\n` +
          `Digite *menu* para voltar.`
      );
      return;
    }
  }

  if (session.step === 'CHOOSE_MODEL') {
    const idx = parseInt(msg, 10) - 1;
    const modelos = session.data.modelos || [];
    if (isNaN(idx) || idx < 0 || idx >= modelos.length) {
      await sendWhatsAppText(jid, `Opção inválida. Digite um número de *1* a *${modelos.length}* (ou *cancelar*).`);
      return;
    }
    const chosen = modelos[idx];
    chatSessions.set(senderPhone, {
      step: 'ENTER_QTY',
      data: { ...session.data, modelo: chosen },
    });
    await sendWhatsAppText(
      jid,
      `Modelo selecionado: *${chosen.nome}*\n\nDigite agora a *quantidade de peças* produzidas hoje:`
    );
    return;
  }

  if (session.step === 'ENTER_QTY') {
    const qty = parseInt(msg.replace(/\D/g, ''), 10);
    if (isNaN(qty) || qty <= 0 || qty > 50000) {
      await sendWhatsAppText(jid, 'Quantidade inválida. Digite apenas números maiores que zero (Ex: 150).');
      return;
    }
    const { modelo, loteId, loteLabel } = session.data;
    const unitRate = employee.role === 'funcionaria_dobra' ? Number(modelo.valor_dobra) : Number(modelo.valor_costura);
    const total = qty * unitRate;

    chatSessions.set(senderPhone, {
      step: 'CONFIRM_ENTRY',
      data: { ...session.data, qty, total },
    });

    await sendWhatsAppText(
      jid,
      `📋 *Confirme seu lançamento:*\n\n` +
        `• Etapa: *${employee.role === 'funcionaria_dobra' ? 'Dobra' : 'Costura'}*\n` +
        `• Modelo: *${modelo.nome}*\n` +
        `• Lote: *${loteLabel}*\n` +
        `• Quantidade: *${qty} peças*\n` +
        `• Valor estimado: *R$ ${total.toFixed(2)}*\n\n` +
        `Responda *SIM* para gravar ou *NÃO* para cancelar.`
    );
    return;
  }

  if (session.step === 'CONFIRM_ENTRY') {
    if (['sim', 's', 'confirmar', 'confirmo'].includes(lower)) {
      const { modelo, loteId, qty, total } = session.data;

      try {
        if (employee.role === 'funcionaria_dobra') {
          // Validação: só conta peça que passou pela costura
          const [{ rows: cRows }, { rows: dRows }] = await Promise.all([
            pool.query(
              `SELECT COALESCE(SUM(quantidade), 0) as total FROM public.producao_costura WHERE modelo_id = $1 ${loteId ? 'AND lote_id = $2' : ''}`,
              loteId ? [modelo.id, loteId] : [modelo.id]
            ),
            pool.query(
              `SELECT COALESCE(SUM(quantidade), 0) as total FROM public.producao_dobra WHERE modelo_id = $1 ${loteId ? 'AND lote_id = $2' : ''}`,
              loteId ? [modelo.id, loteId] : [modelo.id]
            ),
          ]);
          const disponivel = Number(cRows[0].total) - Number(dRows[0].total);
          if (qty > disponivel) {
            chatSessions.delete(senderPhone);
            await sendWhatsAppText(
              jid,
              `⚠️ *Lançamento bloqueado:* há apenas *${Math.max(0, disponivel)} peças* costuradas aguardando dobra neste modelo/lote.`
            );
            return;
          }

          const { rows: ins } = await pool.query(
            `INSERT INTO public.producao_dobra (funcionaria_id, modelo_id, lote_id, data, quantidade, observacoes, created_by)
             VALUES ($1, $2, $3, CURRENT_DATE, $4, 'Lançado via WhatsApp', $1) RETURNING id`,
            [employee.id, modelo.id, loteId, qty]
          );
          await pool.query(
            `INSERT INTO public.historico_alteracoes (tabela, registro_id, campo, valor_anterior, valor_novo, alterado_por)
             VALUES ('producao_dobra', $1, 'criacao_whatsapp', NULL, $2, $3)`,
            [ins[0].id, `qtd=${qty}, modelo=${modelo.id}`, employee.id]
          );
        } else {
          const { rows: ins } = await pool.query(
            `INSERT INTO public.producao_costura (costureira_id, modelo_id, lote_id, data, quantidade, observacoes, created_by)
             VALUES ($1, $2, $3, CURRENT_DATE, $4, 'Lançado via WhatsApp', $1) RETURNING id`,
            [employee.id, modelo.id, loteId, qty]
          );
          await pool.query(
            `INSERT INTO public.historico_alteracoes (tabela, registro_id, campo, valor_anterior, valor_novo, alterado_por)
             VALUES ('producao_costura', $1, 'criacao_whatsapp', NULL, $2, $3)`,
            [ins[0].id, `qtd=${qty}, modelo=${modelo.id}`, employee.id]
          );
        }

        chatSessions.delete(senderPhone);
        await sendWhatsAppText(
          jid,
          `✅ *Produção registrada com sucesso!*\n\n` +
            `• Quantidade: *${qty} peças*\n` +
            `• Valor gerado: *R$ ${total.toFixed(2)}*\n\n` +
            `Digite *menu* quando precisar lançar novamente.`
        );
      } catch (err) {
        chatSessions.delete(senderPhone);
        await sendWhatsAppText(jid, `❌ Erro ao salvar no banco: ${err.message}`);
      }
    } else {
      chatSessions.delete(senderPhone);
      await sendWhatsAppText(jid, '❌ Lançamento cancelado. Digite *menu* para recomeçar.');
    }
    return;
  }

  // Se mandou qualquer outra palavra sem estar num fluxo, oferece o menu se mencionar produção/avental
  if (lower.includes('produ') || lower.includes('lanç') || lower.includes('lanc') || lower.includes('valor') || lower.includes('saldo')) {
    chatSessions.set(senderPhone, { step: 'MENU', data: {} });
    await sendWhatsAppText(
      jid,
      `Olá, *${firstName}*! 👋\n\n` +
        `*1.* Lançar produção de hoje\n` +
        `*2.* Consultar meus ganhos\n\n` +
        `_Responda *1* ou *2*._`
    );
  }
}

async function sendWhatsAppText(phoneOrJid, text) {
  if (!sock || connectionState !== 'connected') {
    throw new Error('WhatsApp não está conectado');
  }
  const jid = phoneOrJid.includes('@') ? phoneOrJid : toWaJid(phoneOrJid);
  if (!jid) throw new Error('Número de telefone inválido');
  await sock.sendMessage(jid, { text });
}

async function startBaileys() {
  try {
    connectionState = 'connecting';
    lastError = null;
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version } = await fetchLatestBaileysVersion();
    currentWaVersion = version.join('.');

    sock = makeWASocket({
      version,
      auth: state,
      logger,
      printQRInTerminal: false,
      browser: ['Avental Flow', 'Chrome', '126.0.0'],
      syncFullHistory: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;
      if (qr) {
        connectionState = 'qr';
        currentQrDataUrl = await QRCode.toDataURL(qr);
      }
      if (connection === 'open') {
        connectionState = 'connected';
        currentQrDataUrl = null;
        connectedPhone = sock?.user?.id?.split(':')[0] || null;
        console.log(`✅ Baileys conectado! Número: ${connectedPhone} | WA v${currentWaVersion}`);
      }
      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
        connectionState = 'disconnected';
        currentQrDataUrl = null;
        connectedPhone = null;
        if (statusCode === DisconnectReason.loggedOut) {
          fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          fs.mkdirSync(AUTH_DIR, { recursive: true });
        }
        if (shouldReconnect) {
          setTimeout(startBaileys, 4000);
        }
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages) {
        if (!m.message || m.key.fromMe) continue;
        const text =
          m.message.conversation ||
          m.message.extendedTextMessage?.text ||
          '';
        if (text) {
          await handleIncomingBotMessage(m.key.remoteJid, text);
        }
      }
    });
  } catch (err) {
    lastError = err.message;
    connectionState = 'disconnected';
    console.error('Erro ao iniciar Baileys:', err);
    setTimeout(startBaileys, 10000);
  }
}

function getBaileysPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync('/opt/aventalflow-whatsapp/node_modules/@whiskeysockets/baileys/package.json', 'utf8'));
    return pkg.version;
  } catch {
    return 'desconhecida';
  }
}

let isUpdatingBaileys = false;

async function checkAndAutoUpdateBaileys() {
  if (isUpdatingBaileys) return;
  try {
    const current = getBaileysPackageVersion();
    const resp = await fetch('https://registry.npmjs.org/@whiskeysockets/baileys/latest');
    if (!resp.ok) return;
    const data = await resp.json();
    const latest = data?.version;
    if (latest && current !== 'desconhecida' && latest !== current) {
      isUpdatingBaileys = true;
      console.log(`🔄 Nova versão do Baileys detectada (${current} -> ${latest}). Atualizando automaticamente...`);
      exec(
        'cd /opt/aventalflow-whatsapp && npm install @whiskeysockets/baileys@latest --no-audit --no-fund && pm2 restart aventalflow-whatsapp',
        (err, _stdout, stderr) => {
          isUpdatingBaileys = false;
          if (err) console.error('Auto-update Baileys falhou:', stderr);
        }
      );
    }
  } catch (err) {
    isUpdatingBaileys = false;
    console.warn('Falha ao verificar atualização do Baileys:', err.message);
  }
}

function readJson(req) {
  return new Promise((resolve) => {
    let d = '';
    req.on('data', (c) => { d += c; });
    req.on('end', () => {
      try { resolve(d ? JSON.parse(d) : {}); } catch { resolve({}); }
    });
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  });
  res.end(JSON.stringify(data));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    });
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const p = url.pathname;

  try {
    if (p === '/whatsapp/status' && req.method === 'GET') {
      return sendJson(res, 200, {
        state: connectionState,
        qrDataUrl: currentQrDataUrl,
        phone: connectedPhone,
        waVersion: currentWaVersion,
        baileysVersion: getBaileysPackageVersion(),
        lastError,
      });
    }

    if (p === '/whatsapp/reconnect' && req.method === 'POST') {
      if (sock) {
        try { sock.end(); } catch {}
      }
      startBaileys();
      return sendJson(res, 200, { ok: true, message: 'Reconectando Baileys...' });
    }

    if (p === '/whatsapp/logout' && req.method === 'POST') {
      if (sock) {
        try { await sock.logout(); } catch {}
      }
      fs.rmSync(AUTH_DIR, { recursive: true, force: true });
      fs.mkdirSync(AUTH_DIR, { recursive: true });
      connectionState = 'disconnected';
      currentQrDataUrl = null;
      connectedPhone = null;
      setTimeout(startBaileys, 1500);
      return sendJson(res, 200, { ok: true, message: 'Sessão desconectada.' });
    }

    if (p === '/whatsapp/send' && req.method === 'POST') {
      const { phone, message } = await readJson(req);
      if (!phone || !message) return sendJson(res, 400, { error: 'phone e message são obrigatórios' });
      await sendWhatsAppText(phone, message);
      return sendJson(res, 200, { ok: true });
    }

    if (p === '/whatsapp/update-baileys' && req.method === 'POST') {
      exec(
        'cd /opt/aventalflow-whatsapp && npm install @whiskeysockets/baileys@latest --no-audit --no-fund && pm2 restart aventalflow-whatsapp',
        (err, stdout, stderr) => {
          if (err) console.error('Update Baileys err:', stderr);
        }
      );
      return sendJson(res, 200, {
        ok: true,
        message: 'Atualizando @whiskeysockets/baileys para a versão mais recente e reiniciando serviço...',
      });
    }

    return sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    return sendJson(res, 500, { error: err.message });
  }
});

async function checkAndSendBirthdayMessages() {
  if (!sock || connectionState !== 'connected') return;
  try {
    const now = new Date();
    // Envia a partir das 08:00 da manhã (horário local da VPS)
    if (now.getHours() < 8) return;

    const todayStr = now.toISOString().slice(0, 10);
    const { rows: aniversariantes } = await pool.query(
      `SELECT id, nome, telefone
       FROM public.profiles
       WHERE data_nascimento IS NOT NULL
         AND telefone IS NOT NULL
         AND EXTRACT(MONTH FROM data_nascimento) = EXTRACT(MONTH FROM CURRENT_DATE)
         AND EXTRACT(DAY FROM data_nascimento) = EXTRACT(DAY FROM CURRENT_DATE)`
    );

    for (const person of aniversariantes) {
      // Evita enviar duas vezes no mesmo dia
      const { rows: alreadySent } = await pool.query(
        `SELECT id FROM public.historico_alteracoes
         WHERE tabela = 'aniversario_whatsapp' AND registro_id = $1 AND campo = $2 LIMIT 1`,
        [person.id, todayStr]
      );
      if (alreadySent.length > 0) continue;

      const firstName = (person.nome || 'Colega').trim().split(' ')[0];
      const msg =
        `🎂🎉 *Feliz Aniversário, ${firstName}!* 🎉🎂\n\n` +
        `Toda a equipe da *Avental Flow* deseja a você muita saúde, paz, alegrias e sucesso!\n` +
        `Obrigado por fazer parte do nosso time e pelo seu trabalho de todos os dias! 💖✨`;

      try {
        await sendWhatsAppText(person.telefone, msg);
        await pool.query(
          `INSERT INTO public.historico_alteracoes (tabela, registro_id, campo, valor_anterior, valor_novo)
           VALUES ('aniversario_whatsapp', $1, $2, NULL, 'enviado')`,
          [person.id, todayStr]
        );
        console.log(`🎂 Mensagem de aniversário enviada para ${person.nome} (${person.telefone})`);
      } catch (sendErr) {
        console.warn(`Falha ao enviar aniversário para ${person.nome}:`, sendErr.message);
      }
    }
  } catch (err) {
    console.warn('Erro ao verificar aniversariantes:', err.message);
  }
}

async function checkAndSendDailySummary() {
  if (!sock || connectionState !== 'connected') return;
  try {
    const now = new Date();
    // Dispara a partir das 18:00
    if (now.getHours() < 18) return;

    const todayStr = now.toISOString().slice(0, 10);
    const { rows: alreadySent } = await pool.query(
      `SELECT id FROM public.historico_alteracoes
       WHERE tabela = 'resumo_diario_whatsapp' AND campo = $1 LIMIT 1`,
      [todayStr]
    );
    if (alreadySent.length > 0) return;

    const { rows: cfgRows } = await pool.query(
      `SELECT valor FROM public.configuracoes WHERE chave = 'whatsapp_admin' LIMIT 1`
    );
    const adminPhone = cfgRows[0]?.valor;
    if (!adminPhone) return;

    const [cRes, dRes, pRes, pedRes] = await Promise.all([
      pool.query(`SELECT COALESCE(SUM(quantidade), 0) as total FROM public.producao_costura WHERE data = CURRENT_DATE`),
      pool.query(`SELECT COALESCE(SUM(quantidade), 0) as total FROM public.producao_dobra WHERE data = CURRENT_DATE`),
      pool.query(`SELECT COALESCE(SUM(quantidade), 0) as total FROM public.perdas WHERE data = CURRENT_DATE`),
      pool.query(
        `SELECT
           COUNT(*) FILTER (WHERE status = 'pendente') as pendentes,
           COUNT(*) FILTER (WHERE status = 'aprovado') as aguardando_despacho
         FROM public.pedidos_material`
      ),
    ]);

    const costurado = Number(cRes.rows[0]?.total || 0);
    const dobrado = Number(dRes.rows[0]?.total || 0);
    const perdas = Number(pRes.rows[0]?.total || 0);
    const pedPendentes = Number(pedRes.rows[0]?.pendentes || 0);
    const pedDespacho = Number(pedRes.rows[0]?.aguardando_despacho || 0);

    const summaryMsg =
      `📊 *Resumo Diário — Avental Flow (${todayStr})*\n\n` +
      `✂️ *Costurado hoje:* ${costurado.toLocaleString('pt-BR')} peças\n` +
      `📦 *Dobrado hoje:* ${dobrado.toLocaleString('pt-BR')} peças\n` +
      `⚠️ *Perdas registradas:* ${perdas.toLocaleString('pt-BR')} peças\n\n` +
      `🚚 *Pedidos de Material:*\n` +
      `• Pendentes de aprovação: *${pedPendentes}*\n` +
      `• Aguardando despacho: *${pedDespacho}*`;

    await sendWhatsAppText(adminPhone, summaryMsg);
    await pool.query(
      `INSERT INTO public.historico_alteracoes (tabela, registro_id, campo, valor_anterior, valor_novo)
       VALUES ('resumo_diario_whatsapp', $1, $2, NULL, 'enviado')`,
      ['00000000-0000-0000-0000-000000000000', todayStr]
    );
    console.log(`📊 Resumo diário enviado para Admin (${adminPhone})`);
  } catch (err) {
    console.warn('Erro ao enviar resumo diário:', err.message);
  }
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Avental Flow Baileys API rodando em 127.0.0.1:${PORT}`);
  startBaileys();
  // Verificação automática de atualização do Baileys ao iniciar e a cada 12 horas
  setTimeout(checkAndAutoUpdateBaileys, 15000);
  setInterval(checkAndAutoUpdateBaileys, 12 * 60 * 60 * 1000);
  // Verificação automática de aniversariantes a cada 30 minutos
  setTimeout(checkAndSendBirthdayMessages, 25000);
  setInterval(checkAndSendBirthdayMessages, 30 * 60 * 1000);
  // Verificação automática de resumo diário das 18h a cada 15 minutos
  setTimeout(checkAndSendDailySummary, 35000);
  setInterval(checkAndSendDailySummary, 15 * 60 * 1000);
});
