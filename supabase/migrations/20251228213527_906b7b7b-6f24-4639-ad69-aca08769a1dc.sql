-- Primeiro adicionar as colunas que faltam
ALTER TABLE public.modelos_avental 
ADD COLUMN IF NOT EXISTS gramatura integer,
ADD COLUMN IF NOT EXISTS valor_costura_encarregada numeric NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS valor_dobra_encarregada numeric NOT NULL DEFAULT 0;

-- Remover constraint de nome único
ALTER TABLE public.modelos_avental DROP CONSTRAINT IF EXISTS modelos_avental_nome_key;

-- Atualizar modelo existente com a gramatura correta
UPDATE public.modelos_avental 
SET nome = 'Azul sem manga', gramatura = 20, descricao = 'Avental azul sem manga - gramatura 20'
WHERE id = '77b1b986-7cab-4da0-b3f9-72c44ad723af';

-- Inserir os modelos restantes (exceto Azul sem manga g20 que já existe)
INSERT INTO public.modelos_avental (nome, gramatura, descricao) VALUES
-- Branco com manga
('Branco com manga', 20, 'Avental branco com manga - gramatura 20'),
('Branco com manga', 30, 'Avental branco com manga - gramatura 30'),
('Branco com manga', 40, 'Avental branco com manga - gramatura 40'),
('Branco com manga', 50, 'Avental branco com manga - gramatura 50'),
-- Branco sem manga
('Branco sem manga', 20, 'Avental branco sem manga - gramatura 20'),
('Branco sem manga', 30, 'Avental branco sem manga - gramatura 30'),
('Branco sem manga', 40, 'Avental branco sem manga - gramatura 40'),
('Branco sem manga', 50, 'Avental branco sem manga - gramatura 50'),
-- Azul com manga
('Azul com manga', 20, 'Avental azul com manga - gramatura 20'),
('Azul com manga', 30, 'Avental azul com manga - gramatura 30'),
('Azul com manga', 40, 'Avental azul com manga - gramatura 40'),
('Azul com manga', 50, 'Avental azul com manga - gramatura 50'),
-- Azul sem manga (exceto g20)
('Azul sem manga', 30, 'Avental azul sem manga - gramatura 30'),
('Azul sem manga', 40, 'Avental azul sem manga - gramatura 40'),
('Azul sem manga', 50, 'Avental azul sem manga - gramatura 50'),
-- Rosa com manga
('Rosa com manga', 20, 'Avental rosa com manga - gramatura 20'),
('Rosa com manga', 30, 'Avental rosa com manga - gramatura 30'),
('Rosa com manga', 40, 'Avental rosa com manga - gramatura 40'),
('Rosa com manga', 50, 'Avental rosa com manga - gramatura 50'),
-- Rosa sem manga
('Rosa sem manga', 20, 'Avental rosa sem manga - gramatura 20'),
('Rosa sem manga', 30, 'Avental rosa sem manga - gramatura 30'),
('Rosa sem manga', 40, 'Avental rosa sem manga - gramatura 40'),
('Rosa sem manga', 50, 'Avental rosa sem manga - gramatura 50'),
-- Verde com manga
('Verde com manga', 20, 'Avental verde com manga - gramatura 20'),
('Verde com manga', 30, 'Avental verde com manga - gramatura 30'),
('Verde com manga', 40, 'Avental verde com manga - gramatura 40'),
('Verde com manga', 50, 'Avental verde com manga - gramatura 50'),
-- Verde sem manga
('Verde sem manga', 20, 'Avental verde sem manga - gramatura 20'),
('Verde sem manga', 30, 'Avental verde sem manga - gramatura 30'),
('Verde sem manga', 40, 'Avental verde sem manga - gramatura 40'),
('Verde sem manga', 50, 'Avental verde sem manga - gramatura 50');