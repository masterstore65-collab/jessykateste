
-- Fix: Replace overly permissive audit log INSERT policy
-- Only admins and encarregadas should be able to insert audit records
DROP POLICY IF EXISTS "Sistema pode inserir histórico" ON public.historico_alteracoes;

CREATE POLICY "Admins e encarregadas podem inserir histórico"
ON public.historico_alteracoes
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'admin'::user_role) OR has_role(auth.uid(), 'encarregada'::user_role)
);
