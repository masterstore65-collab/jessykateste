import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Loader2, DollarSign, Check } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

export function HistoricoPagamentos() {
  const queryClient = useQueryClient();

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
      const { error } = await supabase
        .from('pagamentos')
        .update({ 
          status: 'pago',
          data_pagamento: new Date().toISOString()
        })
        .eq('id', id);
      if (error) throw error;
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
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <DollarSign className="h-5 w-5" />
          Histórico de Pagamentos
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-4">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : pagamentos?.length === 0 ? (
          <p className="text-center text-muted-foreground py-8">
            Nenhum pagamento registrado ainda.
          </p>
        ) : (
          <div className="space-y-3">
            {pagamentos?.map((pag) => (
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
          </div>
        )}
      </CardContent>
    </Card>
  );
}
