-- Adicionar campo de endereço na tabela profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS endereco text;