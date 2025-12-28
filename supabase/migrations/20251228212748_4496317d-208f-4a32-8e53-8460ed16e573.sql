-- Encarregadas podem adicionar membros à sua própria equipe
CREATE POLICY "Encarregadas podem inserir na própria equipe"
ON public.equipes
FOR INSERT
WITH CHECK (
  has_role(auth.uid(), 'encarregada'::user_role) 
  AND encarregada_id = auth.uid()
);

-- Encarregadas podem remover membros da sua própria equipe
CREATE POLICY "Encarregadas podem deletar da própria equipe"
ON public.equipes
FOR DELETE
USING (
  has_role(auth.uid(), 'encarregada'::user_role) 
  AND encarregada_id = auth.uid()
);

-- Encarregadas podem ver profiles de funcionários para adicionar à equipe
CREATE POLICY "Encarregadas podem ver profiles de funcionários"
ON public.profiles
FOR SELECT
USING (
  has_role(auth.uid(), 'encarregada'::user_role)
  AND id IN (
    SELECT user_id FROM user_roles 
    WHERE role IN ('costureira', 'funcionaria_dobra')
  )
);

-- Encarregadas podem ver roles de funcionários
CREATE POLICY "Encarregadas podem ver roles de funcionários"
ON public.user_roles
FOR SELECT
USING (
  has_role(auth.uid(), 'encarregada'::user_role)
  AND role IN ('costureira', 'funcionaria_dobra')
);