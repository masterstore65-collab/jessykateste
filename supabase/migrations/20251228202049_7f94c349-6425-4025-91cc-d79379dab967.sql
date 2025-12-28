-- ================================================
-- SISTEMA DE GESTÃO DE PRODUÇÃO - AVENTAIS
-- ================================================

-- 1. ENUM para tipos de usuário
CREATE TYPE public.user_role AS ENUM ('admin', 'encarregada', 'costureira', 'funcionaria_dobra');

-- 2. ENUM para etapas de produção
CREATE TYPE public.production_stage AS ENUM ('costura', 'dobra');

-- 3. ENUM para motivos de perda (lista fechada)
CREATE TYPE public.loss_reason AS ENUM (
  'defeito_tecido',
  'erro_costura',
  'erro_corte',
  'danificado_transporte',
  'extravio',
  'erro_dobra',
  'outro_aprovado'
);

-- 4. ENUM para status de pagamento
CREATE TYPE public.payment_status AS ENUM ('pendente', 'pago');

-- ================================================
-- TABELA: profiles (dados dos usuários)
-- ================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  telefone TEXT,
  pix_chave TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: user_roles (papéis dos usuários - SEPARADA por segurança)
-- ================================================
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role user_role NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Função para verificar papel (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role user_role)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Função para obter papel do usuário
CREATE OR REPLACE FUNCTION public.get_user_role(_user_id UUID)
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.user_roles
  WHERE user_id = _user_id
  LIMIT 1
$$;

-- ================================================
-- TABELA: bairros (rotas de entrega)
-- ================================================
CREATE TABLE public.bairros (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.bairros ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: modelos_avental (tipos de avental e valores)
-- ================================================
CREATE TABLE public.modelos_avental (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nome TEXT NOT NULL UNIQUE,
  descricao TEXT,
  valor_costura DECIMAL(10,2) NOT NULL DEFAULT 0,
  valor_dobra DECIMAL(10,2) NOT NULL DEFAULT 0,
  ativo BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.modelos_avental ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: equipes (encarregada gerencia sua equipe)
-- ================================================
CREATE TABLE public.equipes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  encarregada_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  membro_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (membro_id) -- cada membro só pode estar em uma equipe
);

ALTER TABLE public.equipes ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: controle_material (logística diária)
-- ================================================
CREATE TABLE public.controle_material (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  bairro_id UUID REFERENCES public.bairros(id) NOT NULL,
  encarregada_id UUID REFERENCES auth.users(id),
  quantidade_entregue INTEGER NOT NULL DEFAULT 0 CHECK (quantidade_entregue >= 0),
  quantidade_recolhida INTEGER NOT NULL DEFAULT 0 CHECK (quantidade_recolhida >= 0),
  observacoes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.controle_material ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: producao_costura (registro diário de costura)
-- ================================================
CREATE TABLE public.producao_costura (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  costureira_id UUID REFERENCES auth.users(id) NOT NULL,
  modelo_id UUID REFERENCES public.modelos_avental(id) NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  observacoes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.producao_costura ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: producao_dobra (registro diário de dobra/embalagem)
-- ================================================
CREATE TABLE public.producao_dobra (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  funcionaria_id UUID REFERENCES auth.users(id) NOT NULL,
  modelo_id UUID REFERENCES public.modelos_avental(id) NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  observacoes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.producao_dobra ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: perdas (registro de material perdido)
-- ================================================
CREATE TABLE public.perdas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  data DATE NOT NULL DEFAULT CURRENT_DATE,
  etapa production_stage NOT NULL,
  responsavel_id UUID REFERENCES auth.users(id) NOT NULL,
  quantidade INTEGER NOT NULL CHECK (quantidade > 0),
  motivo loss_reason NOT NULL,
  modelo_id UUID REFERENCES public.modelos_avental(id),
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.perdas ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: pagamentos (apuração de pagamentos)
-- ================================================
CREATE TABLE public.pagamentos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  funcionario_id UUID REFERENCES auth.users(id) NOT NULL,
  periodo_inicio DATE NOT NULL,
  periodo_fim DATE NOT NULL,
  etapa production_stage NOT NULL,
  quantidade_total INTEGER NOT NULL DEFAULT 0,
  valor_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  status payment_status NOT NULL DEFAULT 'pendente',
  data_pagamento TIMESTAMPTZ,
  observacoes TEXT,
  created_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;

-- ================================================
-- TABELA: historico_alteracoes (auditoria)
-- ================================================
CREATE TABLE public.historico_alteracoes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tabela TEXT NOT NULL,
  registro_id UUID NOT NULL,
  campo TEXT NOT NULL,
  valor_anterior TEXT,
  valor_novo TEXT,
  alterado_por UUID REFERENCES auth.users(id),
  alterado_em TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.historico_alteracoes ENABLE ROW LEVEL SECURITY;

-- ================================================
-- FUNÇÃO: atualizar updated_at
-- ================================================
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Triggers para updated_at
CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_bairros_updated_at BEFORE UPDATE ON public.bairros
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_modelos_avental_updated_at BEFORE UPDATE ON public.modelos_avental
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_controle_material_updated_at BEFORE UPDATE ON public.controle_material
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_producao_costura_updated_at BEFORE UPDATE ON public.producao_costura
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_producao_dobra_updated_at BEFORE UPDATE ON public.producao_dobra
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_pagamentos_updated_at BEFORE UPDATE ON public.pagamentos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ================================================
-- FUNÇÃO: criar profile automaticamente ao signup
-- ================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data ->> 'nome', NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_user();

-- ================================================
-- RLS POLICIES
-- ================================================

-- PROFILES
CREATE POLICY "Admins podem ver todos os profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver profiles da equipe"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND (
      id = auth.uid() OR
      id IN (SELECT membro_id FROM public.equipes WHERE encarregada_id = auth.uid())
    )
  );

CREATE POLICY "Usuários podem ver próprio profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Usuários podem atualizar próprio profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid());

CREATE POLICY "Admins podem atualizar qualquer profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- USER_ROLES
CREATE POLICY "Admins podem ver todas as roles"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Usuários podem ver própria role"
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

CREATE POLICY "Admins podem gerenciar roles"
  ON public.user_roles FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- BAIRROS
CREATE POLICY "Todos autenticados podem ver bairros"
  ON public.bairros FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins podem gerenciar bairros"
  ON public.bairros FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- MODELOS_AVENTAL
CREATE POLICY "Todos autenticados podem ver modelos"
  ON public.modelos_avental FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins podem gerenciar modelos"
  ON public.modelos_avental FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- EQUIPES
CREATE POLICY "Admins podem ver todas as equipes"
  ON public.equipes FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver própria equipe"
  ON public.equipes FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    encarregada_id = auth.uid()
  );

CREATE POLICY "Membros podem ver própria equipe"
  ON public.equipes FOR SELECT
  TO authenticated
  USING (membro_id = auth.uid());

CREATE POLICY "Admins podem gerenciar equipes"
  ON public.equipes FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- CONTROLE_MATERIAL
CREATE POLICY "Admins podem ver todo controle de material"
  ON public.controle_material FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver próprio material"
  ON public.controle_material FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    encarregada_id = auth.uid()
  );

CREATE POLICY "Admins e encarregadas podem inserir material"
  ON public.controle_material FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR 
    public.has_role(auth.uid(), 'encarregada')
  );

CREATE POLICY "Admins podem atualizar material"
  ON public.controle_material FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- PRODUCAO_COSTURA
CREATE POLICY "Admins podem ver toda produção costura"
  ON public.producao_costura FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver produção da equipe"
  ON public.producao_costura FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    costureira_id IN (SELECT membro_id FROM public.equipes WHERE encarregada_id = auth.uid())
  );

CREATE POLICY "Costureiras podem ver própria produção"
  ON public.producao_costura FOR SELECT
  TO authenticated
  USING (costureira_id = auth.uid());

CREATE POLICY "Costureiras podem inserir própria produção"
  ON public.producao_costura FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'costureira') AND costureira_id = auth.uid()
  );

CREATE POLICY "Admins podem inserir produção"
  ON public.producao_costura FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar produção costura"
  ON public.producao_costura FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- PRODUCAO_DOBRA
CREATE POLICY "Admins podem ver toda produção dobra"
  ON public.producao_dobra FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver produção dobra da equipe"
  ON public.producao_dobra FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    funcionaria_id IN (SELECT membro_id FROM public.equipes WHERE encarregada_id = auth.uid())
  );

CREATE POLICY "Funcionárias podem ver própria produção dobra"
  ON public.producao_dobra FOR SELECT
  TO authenticated
  USING (funcionaria_id = auth.uid());

CREATE POLICY "Funcionárias podem inserir própria produção"
  ON public.producao_dobra FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'funcionaria_dobra') AND funcionaria_id = auth.uid()
  );

CREATE POLICY "Admins podem inserir produção dobra"
  ON public.producao_dobra FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar produção dobra"
  ON public.producao_dobra FOR UPDATE
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- PERDAS
CREATE POLICY "Admins podem ver todas as perdas"
  ON public.perdas FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver perdas da equipe"
  ON public.perdas FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    responsavel_id IN (SELECT membro_id FROM public.equipes WHERE encarregada_id = auth.uid())
  );

CREATE POLICY "Usuários podem ver próprias perdas"
  ON public.perdas FOR SELECT
  TO authenticated
  USING (responsavel_id = auth.uid());

CREATE POLICY "Admins e encarregadas podem registrar perdas"
  ON public.perdas FOR INSERT
  TO authenticated
  WITH CHECK (
    public.has_role(auth.uid(), 'admin') OR 
    public.has_role(auth.uid(), 'encarregada')
  );

-- PAGAMENTOS
CREATE POLICY "Admins podem ver todos os pagamentos"
  ON public.pagamentos FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Encarregadas podem ver pagamentos da equipe"
  ON public.pagamentos FOR SELECT
  TO authenticated
  USING (
    public.has_role(auth.uid(), 'encarregada') AND 
    funcionario_id IN (SELECT membro_id FROM public.equipes WHERE encarregada_id = auth.uid())
  );

CREATE POLICY "Funcionários podem ver próprios pagamentos"
  ON public.pagamentos FOR SELECT
  TO authenticated
  USING (funcionario_id = auth.uid());

CREATE POLICY "Admins podem gerenciar pagamentos"
  ON public.pagamentos FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- HISTORICO_ALTERACOES
CREATE POLICY "Admins podem ver histórico"
  ON public.historico_alteracoes FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Sistema pode inserir histórico"
  ON public.historico_alteracoes FOR INSERT
  TO authenticated
  WITH CHECK (true);

-- ================================================
-- ÍNDICES PARA PERFORMANCE
-- ================================================
CREATE INDEX idx_producao_costura_data ON public.producao_costura(data);
CREATE INDEX idx_producao_costura_costureira ON public.producao_costura(costureira_id);
CREATE INDEX idx_producao_dobra_data ON public.producao_dobra(data);
CREATE INDEX idx_producao_dobra_funcionaria ON public.producao_dobra(funcionaria_id);
CREATE INDEX idx_perdas_data ON public.perdas(data);
CREATE INDEX idx_pagamentos_periodo ON public.pagamentos(periodo_inicio, periodo_fim);
CREATE INDEX idx_pagamentos_funcionario ON public.pagamentos(funcionario_id);
CREATE INDEX idx_controle_material_data ON public.controle_material(data);
CREATE INDEX idx_equipes_encarregada ON public.equipes(encarregada_id);
