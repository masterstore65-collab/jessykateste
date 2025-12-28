-- Encarregadas podem inserir produção para membros da sua equipe
CREATE POLICY "Encarregadas podem inserir produção da equipe"
ON public.producao_costura
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'encarregada'::user_role) 
  AND costureira_id IN (
    SELECT membro_id FROM equipes WHERE encarregada_id = auth.uid()
  )
);