-- Criar tabela de pedidos de material
CREATE TABLE public.pedidos_material (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  solicitante_id UUID NOT NULL,
  descricao TEXT NOT NULL,
  quantidade INTEGER NOT NULL DEFAULT 1,
  urgente BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovado', 'recusado', 'entregue')),
  observacoes TEXT,
  resposta_admin TEXT,
  respondido_por UUID,
  respondido_em TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.pedidos_material ENABLE ROW LEVEL SECURITY;

-- Policies: usuários veem seus próprios pedidos
CREATE POLICY "Usuários podem ver seus pedidos"
ON public.pedidos_material
FOR SELECT
TO authenticated
USING (solicitante_id = auth.uid());

-- Usuários podem criar pedidos
CREATE POLICY "Usuários podem criar pedidos"
ON public.pedidos_material
FOR INSERT
TO authenticated
WITH CHECK (solicitante_id = auth.uid());

-- Admins podem ver todos os pedidos
CREATE POLICY "Admins podem ver todos os pedidos"
ON public.pedidos_material
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Admins podem atualizar pedidos
CREATE POLICY "Admins podem atualizar pedidos"
ON public.pedidos_material
FOR UPDATE
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

-- Encarregadas podem ver pedidos da equipe
CREATE POLICY "Encarregadas podem ver pedidos da equipe"
ON public.pedidos_material
FOR SELECT
TO authenticated
USING (
  has_role(auth.uid(), 'encarregada'::user_role) 
  AND solicitante_id IN (
    SELECT membro_id FROM equipes WHERE encarregada_id = auth.uid()
  )
);

-- Trigger para updated_at
CREATE TRIGGER update_pedidos_material_updated_at
BEFORE UPDATE ON public.pedidos_material
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();