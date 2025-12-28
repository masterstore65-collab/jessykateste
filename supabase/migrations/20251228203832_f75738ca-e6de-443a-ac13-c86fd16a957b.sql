-- Adicionar campo código no profiles (matrícula da costureira)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS codigo text;
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_codigo ON public.profiles(codigo) WHERE codigo IS NOT NULL;

-- Criar tabela de lotes
CREATE TABLE public.lotes (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  numero serial UNIQUE NOT NULL,
  descricao text,
  data_criacao date NOT NULL DEFAULT CURRENT_DATE,
  status text NOT NULL DEFAULT 'aberto' CHECK (status IN ('aberto', 'fechado')),
  created_by uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.lotes ENABLE ROW LEVEL SECURITY;

-- Políticas para lotes
CREATE POLICY "Todos autenticados podem ver lotes" 
ON public.lotes FOR SELECT 
TO authenticated
USING (true);

CREATE POLICY "Admins e encarregadas podem criar lotes" 
ON public.lotes FOR INSERT 
TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::user_role) OR has_role(auth.uid(), 'encarregada'::user_role));

CREATE POLICY "Admins podem atualizar lotes" 
ON public.lotes FOR UPDATE 
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Adicionar campo lote_id nas tabelas de produção e controle de material
ALTER TABLE public.controle_material ADD COLUMN IF NOT EXISTS lote_id uuid REFERENCES public.lotes(id);
ALTER TABLE public.producao_costura ADD COLUMN IF NOT EXISTS lote_id uuid REFERENCES public.lotes(id);
ALTER TABLE public.producao_dobra ADD COLUMN IF NOT EXISTS lote_id uuid REFERENCES public.lotes(id);

-- Trigger para updated_at
CREATE TRIGGER update_lotes_updated_at
  BEFORE UPDATE ON public.lotes
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_producao_costura_lote ON public.producao_costura(lote_id);
CREATE INDEX IF NOT EXISTS idx_producao_dobra_lote ON public.producao_dobra(lote_id);
CREATE INDEX IF NOT EXISTS idx_controle_material_lote ON public.controle_material(lote_id);