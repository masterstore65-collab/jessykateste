import { useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Loader2, Calculator, DollarSign, Users, Search } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { format, startOfWeek, endOfWeek } from 'date-fns';
import { registrarAuditoria } from '@/lib/auditoria';

interface ProducaoAgrupada {
  funcionario_id: string;
  funcionario_nome: string;
  pix_chave: string | null;
  quantidade_total: number;
  valor_bruto: number;
  valor_vales: number;
  vale_ids: string[];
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
  const [modoApuracao, setModoApuracao] = useState<'lote' | 'periodo'>('lote');
  const [loteId, setLoteId] = useState('');
  const [dataInicio, setDataInicio] = useState(format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
  const [dataFim, setDataFim] = useState(format(endOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'));
  const [etapa, setEtapa] = useState<'costura' | 'dobra'>('costura');
  const [apuracao, setApuracao] = useState<ProducaoAgrupada[]>([]);
  const [isCalculating, setIsCalculating] = useState(false);
  const [buscaNome, setBuscaNome] = useState('');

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
    if (modoApuracao === 'lote' && !loteId) {
      toast.error('Selecione um lote');
      return;
    }
    if (modoApuracao === 'periodo' && (!dataInicio || !dataFim)) {
      toast.error('Informe o período inicial e final');
      return;
    }

    setIsCalculating(true);
    try {
      if (etapa === 'costura') {
        let query = supabase
          .from('producao_costura')
          .select(`
            costureira_id,
            quantidade,
            modelo:modelos_avental(id, nome, valor_costura)
          `);
        if (modoApuracao === 'lote') {
          query = query.eq('lote_id', loteId);
        } else {
          query = query.gte('data', dataInicio).lte('data', dataFim);
        }

        const { data: producao, error } = await query;
        if (error) throw error;

        // Buscar nomes e chave PIX dos funcionários
        const funcionarioIds = [...new Set(producao?.map(p => p.costureira_id) || [])];
        const { data: profiles } = funcionarioIds.length
          ? await supabase
              .from('profiles')
              .select('id, nome, pix_chave')
              .in('id', funcionarioIds)
          : { data: [] as { id: string; nome: string; pix_chave: string | null }[] };

        const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

        // Agrupar por funcionário
        const agrupado = new Map<string, ProducaoAgrupada>();
        
        producao?.forEach(p => {
          const prof = profileMap.get(p.costureira_id);
          const existing = agrupado.get(p.costureira_id) || {
            funcionario_id: p.costureira_id,
            funcionario_nome: prof?.nome || 'Funcionário',
            pix_chave: prof?.pix_chave || null,
            quantidade_total: 0,
            valor_bruto: 0,
            valor_vales: 0,
            vale_ids: [],
            valor_total: 0,
            detalhes: [],
          };

          const valorUnitario = p.modelo?.valor_costura || 0;
          const valorItem = p.quantidade * valorUnitario;

          existing.quantidade_total += p.quantidade;
          existing.valor_bruto += valorItem;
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

        // Aplicar desconto automático de vales em aberto
        if (funcionarioIds.length > 0) {
          const { data: valesAbertos } = await (supabase as any)
            .from('vales_adiantamentos')
            .select('id, funcionario_id, valor')
            .in('funcionario_id', funcionarioIds)
            .is('descontado_pagamento_id', null);

          valesAbertos?.forEach((v: any) => {
            const item = agrupado.get(v.funcionario_id);
            if (item) {
              item.valor_vales += Number(v.valor || 0);
              item.vale_ids.push(v.id);
              item.valor_total = Math.max(0, item.valor_bruto - item.valor_vales);
            }
          });
        }

        setApuracao(Array.from(agrupado.values()));
      } else {
        let query = supabase
          .from('producao_dobra')
          .select(`
            funcionaria_id,
            quantidade,
            modelo:modelos_avental(id, nome, valor_dobra)
          `);
        if (modoApuracao === 'lote') {
          query = query.eq('lote_id', loteId);
        } else {
          query = query.gte('data', dataInicio).lte('data', dataFim);
        }

        const { data: producao, error } = await query;
        if (error) throw error;

        // Buscar nomes e chave PIX dos funcionários
        const funcionarioIds = [...new Set(producao?.map(p => p.funcionaria_id) || [])];
        const { data: profiles } = funcionarioIds.length
          ? await supabase
              .from('profiles')
              .select('id, nome, pix_chave')
              .in('id', funcionarioIds)
          : { data: [] as { id: string; nome: string; pix_chave: string | null }[] };

        const profileMap = new Map(profiles?.map(p => [p.id, p]) || []);

        // Agrupar por funcionário
        const agrupado = new Map<string, ProducaoAgrupada>();
        
        producao?.forEach(p => {
          const prof = profileMap.get(p.funcionaria_id);
          const existing = agrupado.get(p.funcionaria_id) || {
            funcionario_id: p.funcionaria_id,
            funcionario_nome: prof?.nome || 'Funcionário',
            pix_chave: prof?.pix_chave || null,
            quantidade_total: 0,
            valor_bruto: 0,
            valor_vales: 0,
            vale_ids: [],
            valor_total: 0,
            detalhes: [],
          };

          const valorUnitario = p.modelo?.valor_dobra || 0;
          const valorItem = p.quantidade * valorUnitario;

          existing.quantidade_total += p.quantidade;
          existing.valor_bruto += valorItem;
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

        // Aplicar desconto automático de vales em aberto
        if (funcionarioIds.length > 0) {
          const { data: valesAbertos } = await (supabase as any)
            .from('vales_adiantamentos')
            .select('id, funcionario_id, valor')
            .in('funcionario_id', funcionarioIds)
            .is('descontado_pagamento_id', null);

          valesAbertos?.forEach((v: any) => {
            const item = agrupado.get(v.funcionario_id);
            if (item) {
              item.valor_vales += Number(v.valor || 0);
              item.vale_ids.push(v.id);
              item.valor_total = Math.max(0, item.valor_bruto - item.valor_vales);
            }
          });
        }

        // Aplicar desconto automático de vales em aberto (Dobra)
        if (funcionarioIds.length > 0) {
          const { data: valesAbertos } = await (supabase as any)
            .from('vales_adiantamentos')
            .select('id, funcionario_id, valor')
            .in('funcionario_id', funcionarioIds)
            .is('descontado_pagamento_id', null);

          valesAbertos?.forEach((v: any) => {
            const item = agrupado.get(v.funcionario_id);
            if (item) {
              item.valor_vales += Number(v.valor || 0);
              item.vale_ids.push(v.id);
              item.valor_total = Math.max(0, item.valor_bruto - item.valor_vales);
            }
          });
        }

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
      let pInicio = dataInicio;
      let pFim = dataFim;

      if (modoApuracao === 'lote') {
        const lote = lotes?.find(l => l.id === loteId);
        if (!lote) throw new Error('Lote não encontrado');

        const ano = lote.ano;
        const semana = lote.semana;
        const primeiroDiaAno = new Date(ano, 0, 1);
        const diasOffset = (semana - 1) * 7;
        const periodoInicio = new Date(primeiroDiaAno);
        periodoInicio.setDate(primeiroDiaAno.getDate() + diasOffset);
        const diaSemana = periodoInicio.getDay();
        const ajuste = diaSemana === 0 ? -6 : 1 - diaSemana;
        periodoInicio.setDate(periodoInicio.getDate() + ajuste);
        const periodoFim = new Date(periodoInicio);
        periodoFim.setDate(periodoInicio.getDate() + 6);

        pInicio = periodoInicio.toISOString().split('T')[0];
        pFim = periodoFim.toISOString().split('T')[0];
      }

      const { data: inserted, error } = await supabase
        .from('pagamentos')
        .insert({
          funcionario_id: item.funcionario_id,
          lote_id: modoApuracao === 'lote' ? loteId : null,
          etapa: etapa,
          quantidade_total: item.quantidade_total,
          valor_total: item.valor_total,
          periodo_inicio: pInicio,
          periodo_fim: pFim,
          status: 'pendente',
          created_by: userId,
        })
        .select('id')
        .single();

      if (error) throw error;

      if (inserted?.id) {
        if (item.vale_ids && item.vale_ids.length > 0) {
          await (supabase as any)
            .from('vales_adiantamentos')
            .update({ descontado_pagamento_id: inserted.id })
            .in('id', item.vale_ids);
        }
        await registrarAuditoria({
          tabela: 'pagamentos',
          registroId: inserted.id,
          campo: 'criacao',
          valorAnterior: null,
          valorNovo: `valor=R$${item.valor_total.toFixed(2)}, bruto=R$${item.valor_bruto.toFixed(2)}, vales=R$${item.valor_vales.toFixed(2)}, qtd=${item.quantidade_total}, etapa=${etapa}`,
          alteradoPor: userId,
        });
      }
    },
    onSuccess: () => {
      toast.success('Pagamento gerado com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['pagamentos'] });
      queryClient.invalidateQueries({ queryKey: ['pagamentos-por-lote'] });
      queryClient.invalidateQueries({ queryKey: ['vales-adiantamentos'] });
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
        <div className="space-y-2">
          <Label>Modo de Apuração</Label>
          <Tabs value={modoApuracao} onValueChange={(v) => { setModoApuracao(v as 'lote' | 'periodo'); setApuracao([]); }}>
            <TabsList className="w-full">
              <TabsTrigger value="lote" className="flex-1">Por Lote / Semana</TabsTrigger>
              <TabsTrigger value="periodo" className="flex-1">Por Período (Semanal / Quinzenal)</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {modoApuracao === 'lote' ? (
            <div className="space-y-2">
              <Label>Lote/Semana</Label>
              <Select value={loteId} onValueChange={(v) => { setLoteId(v); setApuracao([]); }}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o lote" />
                </SelectTrigger>
                <SelectContent>
                  {lotes?.map((lote) => (
                    <SelectItem key={lote.id} value={lote.id}>
                      {lote.descricao || `Lote ${lote.semana.toString().padStart(2, '0')} - ${lote.ano}`}
                      {lote.status === 'fechado' && ' (Fechado)'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-2">
                <Label>Data Início</Label>
                <Input type="date" value={dataInicio} onChange={(e) => { setDataInicio(e.target.value); setApuracao([]); }} />
              </div>
              <div className="space-y-2">
                <Label>Data Fim</Label>
                <Input type="date" value={dataFim} onChange={(e) => { setDataFim(e.target.value); setApuracao([]); }} />
              </div>
            </div>
          )}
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
          disabled={(modoApuracao === 'lote' && !loteId) || isCalculating}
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
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                <div className="relative">
                  <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                  <Input
                    value={buscaNome}
                    onChange={(e) => setBuscaNome(e.target.value)}
                    placeholder="Buscar funcionária..."
                    className="pl-8 h-8 text-xs w-full sm:w-52"
                  />
                </div>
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
            </div>

            <div className="space-y-3">
              {apuracao
                .filter((item) =>
                  !buscaNome.trim() ||
                  item.funcionario_nome.toLowerCase().includes(buscaNome.trim().toLowerCase())
                )
                .map((item) => {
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
                        <p className="text-xs font-mono text-muted-foreground mt-0.5">
                          PIX: {item.pix_chave || 'Não cadastrada'}
                        </p>
                      </div>
                      <div className="text-right flex items-center gap-3">
                        <div>
                          <p className="text-lg font-bold text-success">
                            R$ {item.valor_total.toFixed(2)}
                          </p>
                          {item.valor_vales > 0 && (
                            <p className="text-[11px] text-amber-700 font-medium">
                              Bruto R$ {item.valor_bruto.toFixed(2)} − Vales R$ {item.valor_vales.toFixed(2)}
                            </p>
                          )}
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
