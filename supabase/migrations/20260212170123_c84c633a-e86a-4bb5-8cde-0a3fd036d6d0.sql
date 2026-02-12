
-- Fix: Remove overly broad encarregada profile policy
-- The team-scoped policy "Encarregadas podem ver profiles da equipe" already provides proper access
DROP POLICY IF EXISTS "Encarregadas podem ver profiles de funcionários" ON public.profiles;
