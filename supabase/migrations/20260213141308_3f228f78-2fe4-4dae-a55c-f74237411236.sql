
-- Allow encarregadas to update profiles of their team members
CREATE POLICY "Encarregadas podem atualizar profiles da equipe"
ON public.profiles
FOR UPDATE
USING (
  has_role(auth.uid(), 'encarregada'::user_role) 
  AND id IN (
    SELECT membro_id FROM equipes WHERE encarregada_id = auth.uid()
  )
);

-- Allow encarregadas to update roles of their team members (costureira/funcionaria_dobra only)
CREATE POLICY "Encarregadas podem atualizar roles da equipe"
ON public.user_roles
FOR UPDATE
USING (
  has_role(auth.uid(), 'encarregada'::user_role)
  AND user_id IN (
    SELECT membro_id FROM equipes WHERE encarregada_id = auth.uid()
  )
  AND role IN ('costureira'::user_role, 'funcionaria_dobra'::user_role)
);
