-- Add week and year columns to lotes table
ALTER TABLE public.lotes 
ADD COLUMN semana integer,
ADD COLUMN ano integer;

-- Update existing records to calculate week/year from data_criacao
UPDATE public.lotes 
SET semana = EXTRACT(WEEK FROM data_criacao)::integer,
    ano = EXTRACT(YEAR FROM data_criacao)::integer;

-- Make columns NOT NULL after setting values
ALTER TABLE public.lotes 
ALTER COLUMN semana SET NOT NULL,
ALTER COLUMN ano SET NOT NULL,
ALTER COLUMN semana SET DEFAULT EXTRACT(WEEK FROM CURRENT_DATE)::integer,
ALTER COLUMN ano SET DEFAULT EXTRACT(YEAR FROM CURRENT_DATE)::integer;

-- Add unique constraint for week/year combination
ALTER TABLE public.lotes 
ADD CONSTRAINT lotes_semana_ano_unique UNIQUE (semana, ano);