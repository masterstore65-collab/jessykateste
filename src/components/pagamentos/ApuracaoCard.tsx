import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Loader2, Calculator, DollarSign, Users } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

interface ProducaoAgrupada {
  funcionario_id: string;
  funcionario_nome: string;
  quantidade_total: number;
  valor_total: number;
  detalhes: {
    modelo_nome: string;
    quantidade: number;
    valor_unitario: number;
    valor_total: number;
  }[];
}

export function ApuracaoCard({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const [loteId, setLoteId] = useState('');
  const [etapa, setEtapa] = useState<'costura' | 'dobra'>('costura');
  const [apuracao, setApuracao] = useState<ProducaoAgrupada[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);

  const { data: lotes } = useQuery({
    queryKey: ['lotes-todos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lotes')
        .select('*')
        .order('semana', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: pagamentosExistentes } = useQuery({
    queryKey: ['pagamentos-por-lote', loteId, etapa],
    queryFn: async () => {
      if (!loteId) return [];
      const { data, error } = await supabase
        .from('pagamentos')
        .select('funcionario_id')
        .eq('lote_id', loteId)
        .eq('etapa', etapa);
      if (error) throw error;
      return data.map(p => p.funcionario_id);
    },
    enabled: !!loteId,
  });

  const calcularApuracao = async () => {
    if (!loteId) {
      toast.error('Selecione um lote');
      return;
    }

    setIsCalculating(true);
    try {
      const lote = lotes?.find(l => l.id === loteId);
      if (!lote) throw new Error('Lote não encontrado');

      if (etapa === 'costura') {
        const { data: producao, error } = await supabase
          .from('producao_costura')
          .select(`
            costureira_id,
            quantidade,
            modelo:modelos_avental(id, nome, valor_costura)
          `)
          .eq('lote_id', loteId);

        if (error) throw error;

        // Buscar nomes dos funcionários
        const funcionarioIds = [...new Set(producao?.map(p => p.costureira_id) || [])];
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, nome')
          .in('id', funcionarioIds);

        const profileMap = new Map(profiles?.map(p => [p.id, p.nome]) || []);

        // Agrupar por funcionário
        const agrupado = new Map<string, ProducaoAgrupada>();
        
        producao?.forEach(p => {
          const existing = agrupado.get(p.costureira_id) || {
            funcionario_id: p.costureira_id,
            funcionario_nome: profileMap.get(p.costureira_id) || 'Funcionário',
            quantidade_total: 0,
            valor_total: 0,
            detalhes: [],
          };

          const valorUnitario = p.modelo?.valor_costura || 0;
          const valorItem = p.quantidade * valorUnitario;

          existing.quantidade_total += p.quantidade;
          existing.valor_total += valorItem;
          
          // Agrupar por modelo nos detalhes
          const detalheExistente = existing.detalhes.find(d => d.modelo_nome === p.modelo?.nome);
          if (detalheExistente) {
            detalheExistente.quantidade += p.quantidade;
            detalheExistente.valor_total += valorItem;
          } else {
            existing.detalhes.push({
              modelo_nome: p.modelo?.nome || 'Modelo',
              quantidade: p.quantidade,
              valor_unitario: valorUnitario,
              valor_total: valorItem,
            });
          }

          agrupado.set(p.costureira_id, existing);
        });

        setApuracao(Array.from(agrupado.values()));
      } else {
        const { data: producao, error } = await supabase
          .from('producao_dobra')
          .select(`
            funcionaria_id,
            quantidade,
            modelo:modelos_avental(id, nome, valor_dobra)
          `)
          .eq('lote_id', loteId);

        if (error) throw error;

        // Buscar nomes dos funcionários
        const funcionarioIds = [...new Set(producao?.map(p => p.funcionaria_id) || [])];
        const { data: profiles } = await supabase
          .from('profiles')
          .select('id, nome')
          .in('id', funcionarioIds);

        const profileMap = new Map(profiles?.map(p => [p.id, p.nome]) || []);

        // Agrupar por funcionário
        const agrupado = new Map<string, ProducaoAgrupada>();
        
        producao?.forEach(p => {
          const existing = agrupado.get(p.funcionaria_id) || {
            funcionario_id: p.funcionaria_id,
            funcionario_nome: profileMap.get(p.funcionaria_id) || 'Funcionário',
            quantidade_total: 0,
            valor_total: 0,
            detalhes: [],
          };

          const valorUnitario = p.modelo?.valor_dobra || 0;
          const valorItem = p.quantidade * valorUnitario;

          existing.quantidade_total += p.quantidade;
          existing.valor_total += valorItem;
          
          // Agrupar por modelo nos detalhes
          const detalheExistente = existing.detalhes.find(d => d.modelo_nome === p.modelo?.nome);
          if (detalheExistente) {
            detalheExistente.quantidade += p.quantidade;
            detalheExistente.valor_total += valorItem;
          } else {
            existing.detalhes.push({
              modelo_nome: p.modelo?.nome || 'Modelo',
              quantidade: p.quantidade,
              valor_unitario: valorUnitario,
              valor_total: valorItem,
            });
          }

          agrupado.set(p.funcionaria_id, existing);
        });

        setApuracao(Array.from(agrupado.values()));
      }

      toast.success('Apuração calculada com sucesso!');
    } catch (error: any) {
      toast.error('Erro ao calcular apuração: ' + error.message);
    } finally {
      setIsCalculating(false);
    }
  };

  const gerarPagamentoMutation = useMutation({
    mutationFn: async (item: ProducaoAgrupada) => {
      const lote = lotes?.find(l => l.id === loteId);
      if (!lote) throw new Error('Lote não encontrado');

      // Calcular período baseado na semana do lote
      const ano = lote.ano;
      const semana = lote.semana;
      
      // Primeiro dia da semana (segunda-feira)
      const primeiroDiaAno = new Date(ano, 0, 1);
      const diasOffset = (semana - 1) * 7;
      const periodoInicio = new Date(primeiroDiaAno);
      periodoInicio.setDate(primeiroDiaAno.getDate() + diasOffset);
      
      // Ajustar para segunda-feira
      const diaSemana = periodoInicio.getDay();
      const ajuste = diaSemana === 0 ? -6 : 1 - diaSemana;
      periodoInicio.setDate(periodoInicio.getDate() + ajuste);
      
      // Último dia da semana (domingo)
      const periodoFim = new Date(periodoInicio);
      periodoFim.setDate(periodoInicio.getDate() + 6);

      const { error } = await supabase.from('pagamentos').insert({
        funcionario_id: item.funcionario_id,
        lote_id: loteId,
        etapa: etapa,
        quantidade_total: item.quantidade_total,
        valor_total: item.valor_total,
        periodo_inicio: periodoInicio.toISOString().split('T')[0],
        periodo_fim: periodoFim.toISOString().split('T')[0],
        status: 'pendente',
        created_by: userId,
      });

      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Pagamento gerado com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['pagamentos'] });
      queryClient.invalidateQueries({ queryKey: ['pagamentos-por-lote'] });
    },
    onError: (error: any) => {
      toast.error('Erro ao gerar pagamento: ' + error.message);
    },
  });

  const gerarTodosPagamentos = async () => {
    const naoGerados = apuracao.filter(
      item => !pagamentosExistentes?.includes(item.funcionario_id)
    );

    if (naoGerados.length === 0) {
      toast.info('Todos os pagamentos já foram gerados para este lote');
      return;
    }

    for (const item of naoGerados) {
      await gerarPagamentoMutation.mutateAsync(item);
    }
  };

  const loteAtual = lotes?.find(l => l.id === loteId);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="h-5 w-5" />
          Apuração de Pagamentos
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Lote/Semana</Label>
            <Select value={loteId} onValueChange={(v) => { setLoteId(v); setApuracao([]); }}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione o lote" />
              </SelectTrigger>
              <SelectContent>
                {lotes?.map((lote) => (
                  <SelectItem key={lote.id} value={lote.id}>
                    Lote {lote.semana.toString().padStart(2, '0')} - {lote.ano}
                    {lote.status === 'fechado' && ' (Fechado)'}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Etapa</Label>
            <Tabs value={etapa} onValueChange={(v) => { setEtapa(v as 'costura' | 'dobra'); setApuracao([]); }}>
              <TabsList className="w-full">
                <TabsTrigger value="costura" className="flex-1">Costura</TabsTrigger>
                <TabsTrigger value="dobra" className="flex-1">Dobra</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        <Button 
          onClick={calcularApuracao} 
          disabled={!loteId || isCalculating}
          className="w-full"
        >
          {isCalculating ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Calculator className="h-4 w-4 mr-2" />
          )}
          Calcular Apuração
        </Button>

        {apuracao.length > 0 && (
          <div className="space-y-4 mt-6">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold flex items-center gap-2">
                <Users className="h-4 w-4" />
                Resultado da Apuração - Lote {loteAtual?.semana.toString().padStart(2, '0')}
              </h3>
              <Button 
                onClick={gerarTodosPagamentos}
                disabled={gerarPagamentoMutation.isPending}
                size="sm"
              >
                {gerarPagamentoMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <DollarSign className="h-4 w-4 mr-2" />
                )}
                Gerar Todos
              </Button>
            </div>

            <div className="space-y-3">
              {apuracao.map((item) => {
                const jaGerado = pagamentosExistentes?.includes(item.funcionario_id);
                
                return (
                  <div
                    key={item.funcionario_id}
                    className="rounded-lg border p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{item.funcionario_nome}</p>
                        <p className="text-sm text-muted-foreground">
                          {item.quantidade_total} unidades • {etapa === 'costura' ? 'Costura' : 'Dobra'}
                        </p>
                      </div>
                      <div className="text-right flex items-center gap-3">
                        <div>
                          <p className="text-lg font-bold text-success">
                            R$ {item.valor_total.toFixed(2)}
                          </p>
                          {jaGerado && (
                            <Badge variant="secondary">Já gerado</Badge>
                          )}
                        </div>
                        {!jaGerado && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => gerarPagamentoMutation.mutate(item)}
                            disabled={gerarPagamentoMutation.isPending}
                          >
                            Gerar
                          </Button>
                        )}
                      </div>
                    </div>
                    
                    <div className="text-sm bg-muted/50 rounded p-2 space-y-1">
                      {item.detalhes.map((detalhe, idx) => (
                        <div key={idx} className="flex justify-between text-muted-foreground">
                          <span>{detalhe.modelo_nome}</span>
                          <span>
                            {detalhe.quantidade} × R$ {detalhe.valor_unitario.toFixed(2)} = R$ {detalhe.valor_total.toFixed(2)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-lg bg-primary/10 p-4 flex justify-between items-center">
              <span className="font-medium">Total Geral</span>
              <span className="text-xl font-bold text-primary">
                R$ {apuracao.reduce((acc, item) => acc + item.valor_total, 0).toFixed(2)}
              </span>
            </div>
          </div>
        )}

        {apuracao.length === 0 && loteId && !isCalculating && (
          <p className="text-center text-muted-foreground py-4">
            Clique em "Calcular Apuração" para ver os valores
          </p>
        )}
      </CardContent>
    </Card>
  );
}
