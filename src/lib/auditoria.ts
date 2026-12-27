import { supabase } from '@/integrations/supabase/client';

interface RegistroAuditoria {
  tabela: string;
  registroId: string;
  campo: string;
  valorAnterior: string | null;
  valorNovo: string | null;
  alteradoPor?: string | null;
}

/**
 * Grava trilha de auditoria na tabela historico_alteracoes.
 * Nunca interrompe o fluxo principal se houver falha silenciosa de RLS, mas registra o erro no console.
 */
export async function registrarAuditoria({
  tabela,
  registroId,
  campo,
  valorAnterior,
  valorNovo,
  alteradoPor,
}: RegistroAuditoria) {
  try {
    const { error } = await supabase.from('historico_alteracoes').insert({
      tabela,
      registro_id: registroId,
      campo,
      valor_anterior: valorAnterior,
      valor_novo: valorNovo,
      alterado_por: alteradoPor || null,
    });
    if (error) {
      console.warn('[Auditoria] Falha ao gravar histórico:', error.message);
    }
  } catch (err) {
    console.warn('[Auditoria] Erro inesperado:', err);
  }
}
