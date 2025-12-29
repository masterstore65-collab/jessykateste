-- Criar tabela de configurações do sistema
CREATE TABLE public.configuracoes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  chave TEXT NOT NULL UNIQUE,
  valor TEXT,
  descricao TEXT,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_by UUID
);

-- Enable RLS
ALTER TABLE public.configuracoes ENABLE ROW LEVEL SECURITY;

-- Apenas admins podem ver e gerenciar configurações
CREATE POLICY "Admins podem ver configurações"
ON public.configuracoes
FOR SELECT
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Admins podem gerenciar configurações"
ON public.configuracoes
FOR ALL
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (has_role(auth.uid(), 'admin'::user_role));

-- Inserir configuração padrão do WhatsApp
INSERT INTO public.configuracoes (chave, valor, descricao)
VALUES ('whatsapp_admin', '', 'Número do WhatsApp do administrador para receber notificações (com DDD, ex: 5516999999999)');

-- Trigger para updated_at
CREATE TRIGGER update_configuracoes_updated_at
BEFORE UPDATE ON public.configuracoes
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();