-- Adicionar política para permitir leitura do whatsapp_admin por todos os usuários autenticados
CREATE POLICY "Authenticated users can read whatsapp_admin config" 
ON public.configuracoes 
FOR SELECT 
USING (auth.uid() IS NOT NULL AND chave = 'whatsapp_admin');