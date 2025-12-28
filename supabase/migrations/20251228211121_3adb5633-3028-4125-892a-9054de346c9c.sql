-- Add lote_id column to pagamentos table
ALTER TABLE public.pagamentos
ADD COLUMN lote_id uuid REFERENCES public.lotes(id);

-- Create index for better performance
CREATE INDEX idx_pagamentos_lote_id ON public.pagamentos(lote_id);