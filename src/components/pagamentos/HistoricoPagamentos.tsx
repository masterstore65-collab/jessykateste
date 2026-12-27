import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Loader2, DollarSign, Check, Search } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { sendWhatsAppMessage } from '@/lib/whatsappApi';

export function HistoricoPagamentos() {
  const queryClient = useQueryClient();
  const [buscaNome, setBuscaNome] = useState('');
  const [filtroStatus, setFiltroStatus] = useState<'todos' | 'pendente' | 'pago'>('todos');
  const [mostrarTodos, setMostrarTodos] = useState(false);

  const { data: pagamentos, isLoading } = useQuery({
    queryKey: ['pagamentos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pagamentos')
        .select(`
          *,
          lote:lotes(semana, ano)
        `)
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  const { data: funcionarios } = useQuery({
    queryKey: ['funcionarios-map'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nome');
      if (error) throw error;
      return new Map(data.map(f => [f.id, f.nome]));
    },
  });

  const marcarPagoMutation = useMutation({
    mutationFn: async (id: string) => {
      const pag = pagamentos?.find((p) => p.id === id);
      const { error } = await supabase
        .from('pagamentos')
        .update({ 
          status: 'pago',
          data_pagamento: new Date().toISOString()
        })
        .eq('id', id);
      if (error) throw error;

      // Notificar funcionária via WhatsApp (Baileys) se houver telefone cadastrado
      if (pag?.funcionario_id) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('nome, telefone')
          .eq('id', pag.funcionario_id)
          .single();
        if (prof?.telefone) {
          const firstName = (prof.nome || '').split(' ')[0] || 'Colega';
          const etapaLabel = pag.etapa === 'costura' ? 'Costura' : 'Dobra';
          await sendWhatsAppMessage(
            prof.telefone,
            `✅ *Pagamento PIX Realizado!*\n\n` +
              `Olá, *${firstName}*! Seu pagamento referente à *${etapaLabel}* (${pag.quantidade_total} peças) foi marcado como *PAGO*.\n` +
              `💰 Valor: *R$ ${Number(pag.valor_total).toFixed(2)}*\n\n` +
              `Qualquer dúvida, confira no sistema Avental Flow.`
          );
        }
      }
    },
    onSuccess: () => {
      toast.success('Pagamento marcado como pago!');
      queryClient.invalidateQueries({ queryKey: ['pagamentos'] });
    },
    onError: (error: any) => {
      toast.error('Erro ao atualizar pagamento: ' + error.message);
    },
  });

  return (
    <Card>
      <CardHeader className="space-y-3">
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="h-5 w-5" />
          Histórico de Pagamentos
        </CardTitle>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
            <Input
              value={buscaNome}
              onChange={(e) => setBuscaNome(e.target.value)}
              placeholder="Buscar por funcionária..."
              className="pl-8 h-8 text-xs"
            />
          </div>
          <div className="flex gap-1.5">
            {[
              { id: 'todos', label: 'Todos' },
              { id: 'pendente', label: 'Pendentes' },
              { id: 'pago', label: 'Pagos' },
            ].map((st) => (
              <Button
                key={st.id}
                type="button"
                size="sm"
                variant={filtroStatus === st.id ? 'default' : 'outline'}
                className="h-8 text-xs"
                onClick={() => {
                  setFiltroStatus(st.id as any);
                  setMostrarTodos(false);
                }}
              >
                {st.label}
              </Button>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (() => {
          const term = buscaNome.trim().toLowerCase();
          const filtrados = (pagamentos || []).filter((pag) => {
            if (filtroStatus !== 'todos' && pag.status !== filtroStatus) return false;
            if (!term) return true;
            const nome = funcionarios?.get(pag.funcionario_id) || '';
            return nome.toLowerCase().includes(term);
          });
          const visiveis = mostrarTodos ? filtrados : filtrados.slice(0, 10);
          if (filtrados.length === 0) {
            return (
              <p className="text-center text-muted-foreground py-8">
                Nenhum pagamento encontrado.
              </p>
            );
          }
          return (
            <div className="space-y-3">
              {visiveis.map((pag) => (
                <div
                  key={pag.id}
                  className="flex items-center justify-between rounded-lg border p-4"
                >
                  <div>
                    <p className="font-medium">
                      {funcionarios?.get(pag.funcionario_id) || 'Funcionário'}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {pag.lote ? (
                        <>Lote {pag.lote.semana.toString().padStart(2, '0')}/{pag.lote.ano}</>
                      ) : (
                        <>
                          {format(new Date(pag.periodo_inicio), 'dd/MM')} - {format(new Date(pag.periodo_fim), 'dd/MM/yyyy')}
                        </>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {pag.quantidade_total} unidades • {pag.etapa === 'costura' ? 'Costura' : 'Dobra'}
                    </p>
                  </div>
                  <div className="text-right flex items-center gap-3">
                    <div>
                      <p className="text-lg font-bold text-success">
                        R$ {Number(pag.valor_total).toFixed(2)}
                      </p>
                      <Badge variant={pag.status === 'pago' ? 'default' : 'secondary'}>
                        {pag.status === 'pago' ? 'Pago' : 'Pendente'}
                      </Badge>
                    </div>
                    {pag.status === 'pendente' && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => marcarPagoMutation.mutate(pag.id)}
                        disabled={marcarPagoMutation.isPending}
                      >
                        <Check className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              {filtrados.length > 10 && (
                <div className="pt-1 text-center">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setMostrarTodos(!mostrarTodos)}
                  >
                    {mostrarTodos ? 'Mostrar menos' : `Ver todos (${filtrados.length})`}
                  </Button>
                </div>
              )}
            </div>
          );
        })()}
      </CardContent>
    </Card>
  );
}
