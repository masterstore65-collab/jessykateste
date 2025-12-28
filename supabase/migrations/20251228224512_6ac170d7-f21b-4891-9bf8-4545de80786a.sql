-- Atualizar função para incluir dados adicionais do signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, nome, codigo, telefone, endereco)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data ->> 'nome', NEW.email),
    NEW.raw_user_meta_data ->> 'codigo',
    NEW.raw_user_meta_data ->> 'telefone',
    NEW.raw_user_meta_data ->> 'endereco'
  );
  RETURN NEW;
END;
$$;