-- Adicionar campo bairro_id na tabela profiles
ALTER TABLE public.profiles
ADD COLUMN bairro_id uuid REFERENCES public.bairros(id) ON DELETE SET NULL;

-- Criar índice para melhor performance
CREATE INDEX idx_profiles_bairro_id ON public.profiles(bairro_id);