-- Adicionar campo motorista_id na tabela controle_material
ALTER TABLE public.controle_material
ADD COLUMN motorista_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Criar índice para melhor performance
CREATE INDEX idx_controle_material_motorista_id ON public.controle_material(motorista_id);

-- Adicionar política para motoristas verem próprio material coletado
CREATE POLICY "Motoristas podem ver próprio material" 
ON public.controle_material 
FOR SELECT 
USING (has_role(auth.uid(), 'motorista') AND motorista_id = auth.uid());

-- Adicionar política para motoristas inserirem coletas
CREATE POLICY "Motoristas podem registrar coletas" 
ON public.controle_material 
FOR INSERT 
WITH CHECK (has_role(auth.uid(), 'motorista'));

-- Adicionar política para motoristas atualizarem próprias coletas
CREATE POLICY "Motoristas podem atualizar próprias coletas" 
ON public.controle_material 
FOR UPDATE 
USING (has_role(auth.uid(), 'motorista') AND motorista_id = auth.uid());