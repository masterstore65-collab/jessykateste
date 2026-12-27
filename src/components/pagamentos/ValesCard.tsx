import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Wallet, Plus, Loader2, Trash2 } from 'lucide-react';
import { format } from 'date-fns';
import { registrarAuditoria } from '@/lib/auditoria';

export function ValesCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [funcionarioId, setFuncionarioId] = useState('');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [observacoes, setObservacoes] = useState('');

  const { data: funcionarios = [] } = useQuery({
    queryKey: ['profiles-vales'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nome')
        .order('nome');
      if (error) throw error;
      return data;
    },
  });

  const { data: vales = [], isLoading } = useQuery({
    queryKey: ['vales-adiantamentos'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('vales_adiantamentos')
        .select('*')
        .order('data', { ascending: false })
        .limit(30);
      if (error) throw error;
      return data as Array<{
        id: string;
        funcionario_id: string;
        valor: number;
        data: string;
        observacoes: string | null;
        descontado_pagamento_id: string | null;
      }>;
    },
  });

  const funcMap = new Map(funcionarios.map((f) => [f.id, f.nome]));

  const criarValeMutation = useMutation({
    mutationFn: async () => {
      const numVal = parseFloat(valor);
      if (!funcionarioId || isNaN(numVal) || numVal <= 0) {
        throw new Error('Selecione a funcionária e informe um valor válido.');
      }

      const { data: ins, error } = await (supabase as any)
        .from('vales_adiantamentos')
        .insert({
          funcionario_id: funcionarioId,
          valor: numVal,
          data,
          observacoes: observacoes.trim() || null,
          created_by: userId,
        })
        .select('id')
        .single();
      if (error) throw error;

      if (ins?.id) {
        await registrarAuditoria({
          tabela: 'vales_adiantamentos',
          registroId: ins.id,
          campo: 'criacao',
          valorAnterior: null,
          valorNovo: `funcionario=${funcionarioId}, valor=R$${numVal.toFixed(2)}`,
          alteradoPor: userId,
        });
      }
    },
    onSuccess: () => {
      toast.success('Vale / adiantamento lançado! Será descontado automaticamente no próximo fechamento PIX.');
      queryClient.invalidateQueries({ queryKey: ['vales-adiantamentos'] });
      setFuncionarioId('');
      setValor('');
      setObservacoes('');
    },
    onError: (err: any) => toast.error(err.message),
  });

  const excluirValeMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await (supabase as any)
        .from('vales_adiantamentos')
        .delete()
        .eq('id', id)
        .is('descontado_pagamento_id', null);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Vale removido.');
      queryClient.invalidateQueries({ queryKey: ['vales-adiantamentos'] });
    },
    onError: () => toast.error('Não foi possível remover este vale.'),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Wallet className="h-5 w-5 text-amber-600" />
          Vales / Adiantamentos (Desconto Automático no PIX)
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Funcionária *</Label>
            <Select value={funcionarioId} onValueChange={setFuncionarioId}>
              <SelectTrigger><SelectValue placeholder="Selecione..." /></SelectTrigger>
              <SelectContent>
                {funcionarios.map((f) => (
                  <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Valor (R$) *</Label>
            <Input
              type="number"
              step="0.01"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="Ex: 50.00"
            />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Data</Label>
            <Input type="date" value={data} onChange={(e) => setData(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Observação</Label>
            <Input
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Motivo / PIX"
            />
          </div>
        </div>

        <Button
          onClick={() => criarValeMutation.mutate()}
          disabled={!funcionarioId || !valor || criarValeMutation.isPending}
          variant="outline"
          className="gap-1.5"
        >
          {criarValeMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Lançar Vale / Adiantamento
        </Button>

        {isLoading ? (
          <p className="text-xs text-muted-foreground">Carregando vales...</p>
        ) : vales.length > 0 && (
          <div className="space-y-2 pt-2 border-t">
            <p className="text-xs font-semibold text-muted-foreground uppercase">Últimos Vales Lançados</p>
            {vales.map((v) => (
              <div key={v.id} className="flex items-center justify-between text-xs border rounded-md p-2.5">
                <div>
                  <span className="font-semibold">{funcMap.get(v.funcionario_id) || 'Funcionária'}</span>
                  <span className="text-muted-foreground ml-2">({v.data})</span>
                  {v.observacoes && <span className="block text-muted-foreground">{v.observacoes}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-amber-700">- R$ {Number(v.valor).toFixed(2)}</span>
                  {v.descontado_pagamento_id ? (
                    <Badge variant="secondary">Descontado</Badge>
                  ) : (
                    <>
                      <Badge variant="outline" className="border-amber-400 text-amber-700">Em aberto</Badge>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive"
                        onClick={() => excluirValeMutation.mutate(v.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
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
