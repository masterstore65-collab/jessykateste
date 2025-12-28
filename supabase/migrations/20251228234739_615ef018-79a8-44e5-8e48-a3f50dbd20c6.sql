-- Remover políticas existentes de bairros
DROP POLICY IF EXISTS "Admins podem gerenciar bairros" ON public.bairros;
DROP POLICY IF EXISTS "Todos autenticados podem ver bairros" ON public.bairros;

-- Recriar políticas como PERMISSIVE (padrão)
CREATE POLICY "Admins podem gerenciar bairros" 
ON public.bairros 
FOR ALL 
TO authenticated
USING (has_role(auth.uid(), 'admin'::user_role))
WITH CHECK (has_role(auth.uid(), 'admin'::user_role));

CREATE POLICY "Todos autenticados podem ver bairros" 
ON public.bairros 
FOR SELECT 
TO authenticated
USING (true);