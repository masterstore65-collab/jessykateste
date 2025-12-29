-- Adicionar política para usuários poderem deletar seus próprios pedidos pendentes
CREATE POLICY "Usuários podem deletar seus pedidos pendentes" 
ON public.pedidos_material 
FOR DELETE 
USING (solicitante_id = auth.uid() AND status = 'pendente');

-- Adicionar política para usuários poderem atualizar seus próprios pedidos pendentes
CREATE POLICY "Usuários podem atualizar seus pedidos pendentes" 
ON public.pedidos_material 
FOR UPDATE 
USING (solicitante_id = auth.uid() AND status = 'pendente')
WITH CHECK (solicitante_id = auth.uid() AND status = 'pendente');