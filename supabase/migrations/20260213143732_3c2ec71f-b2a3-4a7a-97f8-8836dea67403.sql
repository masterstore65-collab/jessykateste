
-- Allow encarregadas to see profiles of costureiras and funcionarias_dobra (needed to add them to teams)
CREATE POLICY "Encarregadas podem ver profiles de costureiras e dobra"
ON public.profiles
FOR SELECT
USING (
  has_role(auth.uid(), 'encarregada'::user_role)
  AND id IN (
    SELECT user_id FROM public.user_roles
    WHERE role IN ('costureira'::user_role, 'funcionaria_dobra'::user_role)
  )
);

-- Allow encarregadas to see all equipes records (to know who is already assigned)
CREATE POLICY "Encarregadas podem ver todas equipes para filtrar disponíveis"
ON public.equipes
FOR SELECT
USING (
  has_role(auth.uid(), 'encarregada'::user_role)
);
