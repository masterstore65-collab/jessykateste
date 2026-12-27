import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Loader2, Plus, Package, Search } from 'lucide-react';
import { format } from 'date-fns';
import { registrarAuditoria } from '@/lib/auditoria';

export default function ProducaoDobra() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [modeloId, setModeloId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [buscaRegistro, setBuscaRegistro] = useState('');
  const [filtroFuncionaria, setFiltroFuncionaria] = useState('todas');
  const [modoVisao, setModoVisao] = useState<'agrupado' | 'lista'>('agrupado');
  const [mostrarTodos, setMostrarTodos] = useState(false);

  const isAdminOrEnc = role === 'admin' || role === 'encarregada';

  const { data: funcionariasDobra = [] } = useQuery({
    queryKey: ['funcionarias-dobra', role],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nome')
        .order('nome');
      if (error) throw error;
      return data || [];
    },
    enabled: !!user && isAdminOrEnc,
  });

  const { data: modelos } = useQuery({
    queryKey: ['modelos-avental'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('modelos_avental')
        .select('*')
        .eq('ativo', true)
        .order('nome');
      if (error) throw error;
      return data;
    },
  });

  const { data: lotes } = useQuery({
    queryKey: ['lotes-abertos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lotes')
        .select('*')
        .eq('status', 'aberto')
        .order('semana', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: producoes, isLoading: loadingProducoes } = useQuery({
    queryKey: ['producao-dobra', user?.id, role],
    queryFn: async () => {
      let query = supabase
        .from('producao_dobra')
        .select(`
          *,
          modelo:modelos_avental(nome, valor_dobra),
          lote:lotes(numero, semana, ano, descricao)
        `)
        .order('data', { ascending: false })
        .limit(isAdminOrEnc ? 200 : 20);
      if (!isAdminOrEnc) {
        query = query.eq('funcionaria_id', user?.id);
      }
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const mutation = useMutation({
    mutationFn: async (values: { data: string; modelo_id: string; lote_id: string | null; quantidade: number; observacoes: string }) => {
      if (values.quantidade <= 0) {
        throw new Error('A quantidade deve ser maior que zero.');
      }

      // Regra obrigatória: Dobra só conta peça que passou pela costura
      let costuraQuery = supabase
        .from('producao_costura')
        .select('quantidade')
        .eq('modelo_id', values.modelo_id);
      let dobraQuery = supabase
        .from('producao_dobra')
        .select('quantidade')
        .eq('modelo_id', values.modelo_id);

      if (values.lote_id) {
        costuraQuery = costuraQuery.eq('lote_id', values.lote_id);
        dobraQuery = dobraQuery.eq('lote_id', values.lote_id);
      }

      const [costuraRes, dobraRes] = await Promise.all([costuraQuery, dobraQuery]);
      if (costuraRes.error) throw costuraRes.error;
      if (dobraRes.error) throw dobraRes.error;

      const totalCosturado = costuraRes.data?.reduce((s, r) => s + r.quantidade, 0) || 0;
      const totalJaDobrado = dobraRes.data?.reduce((s, r) => s + r.quantidade, 0) || 0;
      const saldoDisponivelParaDobra = totalCosturado - totalJaDobrado;

      if (values.quantidade > saldoDisponivelParaDobra) {
        throw new Error(
          `Quantidade excede o saldo disponível da costura (${saldoDisponivelParaDobra} peças costuradas aguardando dobra).`
        );
      }

      const { data: inserted, error } = await supabase
        .from('producao_dobra')
        .insert({
          funcionaria_id: user?.id,
          modelo_id: values.modelo_id,
          lote_id: values.lote_id || null,
          data: values.data,
          quantidade: values.quantidade,
          observacoes: values.observacoes || null,
          created_by: user?.id,
        })
        .select('id')
        .single();
      if (error) throw error;

      if (inserted?.id) {
        await registrarAuditoria({
          tabela: 'producao_dobra',
          registroId: inserted.id,
          campo: 'criacao',
          valorAnterior: null,
          valorNovo: `qtd=${values.quantidade}, modelo=${values.modelo_id}, lote=${values.lote_id || 'avulso'}`,
          alteradoPor: user?.id,
        });
      }
    },
    onSuccess: () => {
      toast.success('Produção registrada com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['producao-dobra'] });
      setModeloId('');
      setLoteId('');
      setQuantidade('');
      setObservacoes('');
    },
    onError: (error) => {
      toast.error('Erro ao registrar produção: ' + error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modeloId || !quantidade) {
      toast.error('Preencha todos os campos obrigatórios');
      return;
    }
    mutation.mutate({
      data,
      modelo_id: modeloId,
      lote_id: loteId || null,
      quantidade: parseInt(quantidade),
      observacoes,
    });
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const allowedRoles = ['encarregada', 'funcionaria_dobra'];
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Produção Dobra" subtitle="Registrar dobra e embalagem" />
      
      <main className="container py-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Novo Registro
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="data">Data *</Label>
                  <Input
                    id="data"
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="lote">Lote</Label>
                  <Select value={loteId} onValueChange={setLoteId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o lote" />
                    </SelectTrigger>
                    <SelectContent>
                      {lotes?.map((lote) => (
                        <SelectItem key={lote.id} value={lote.id}>
                          {lote.descricao || `Lote ${lote.semana.toString().padStart(2, '0')}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="modelo">Modelo *</Label>
                  <Select value={modeloId} onValueChange={setModeloId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o modelo" />
                    </SelectTrigger>
                    <SelectContent>
                      {modelos?.map((modelo) => (
                        <SelectItem key={modelo.id} value={modelo.id}>
                          {modelo.nome}
                          {modelo.gramatura ? ` • ${modelo.gramatura}g` : ''}
                          {modelo.tamanho && modelo.tamanho !== 'Padrão' ? ` • ${modelo.tamanho}` : ''}
                          {` (R$ ${modelo.valor_dobra.toFixed(2)})`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quantidade">Quantidade *</Label>
                  <Input
                    id="quantidade"
                    type="number"
                    min="1"
                    value={quantidade}
                    onChange={(e) => setQuantidade(e.target.value)}
                    placeholder="0"
                    required
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="observacoes">Observações</Label>
                <Textarea
                  id="observacoes"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Opcional"
                />
              </div>
              <Button type="submit" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Package className="h-4 w-4 mr-2" />
                )}
                Registrar Dobra
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>{isAdminOrEnc ? 'Produção de Dobra' : 'Últimos Registros'}</CardTitle>
              {isAdminOrEnc && (
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={modoVisao === 'agrupado' ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setModoVisao('agrupado')}
                  >
                    Agrupado por Funcionária
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={modoVisao === 'lista' ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setModoVisao('lista')}
                  >
                    Lista Completa
                  </Button>
                </div>
              )}
            </div>
            <div className={`grid grid-cols-1 ${isAdminOrEnc ? 'sm:grid-cols-2' : ''} gap-2`}>
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <Input
                  value={buscaRegistro}
                  onChange={(e) => setBuscaRegistro(e.target.value)}
                  placeholder="Buscar funcionária, modelo ou lote..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              {isAdminOrEnc && (
                <Select value={filtroFuncionaria} onValueChange={setFiltroFuncionaria}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Todas as funcionárias" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as funcionárias</SelectItem>
                    {funcionariasDobra.map((f) => (
                      <SelectItem key={f.id} value={f.id}>{f.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </CardHeader>
          <CardContent>
            {loadingProducoes ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (() => {
              const term = buscaRegistro.trim().toLowerCase();
              const filtradas = (producoes || []).filter((prod: any) => {
                if (filtroFuncionaria !== 'todas' && prod.funcionaria_id !== filtroFuncionaria) return false;
                if (!term) return true;
                const funcNome = funcionariasDobra.find((f) => f.id === prod.funcionaria_id)?.nome || '';
                const loteDesc = (prod.lote as any)?.descricao || `Lote ${prod.lote?.semana || ''}`;
                return (
                  String(prod.modelo?.nome || '').toLowerCase().includes(term) ||
                  String(loteDesc).toLowerCase().includes(term) ||
                  String(funcNome).toLowerCase().includes(term)
                );
              });
              if (filtradas.length === 0) {
                return (
                  <p className="text-center text-muted-foreground py-4">
                    Nenhum registro encontrado
                  </p>
                );
              }
              if (isAdminOrEnc && modoVisao === 'agrupado') {
                const gruposMap = new Map<string, { id: string; nome: string; totalPecas: number; totalValor: number; itens: any[] }>();
                filtradas.forEach((prod: any) => {
                  const fid = prod.funcionaria_id || 'sem-id';
                  const nome = funcionariasDobra.find((f) => f.id === fid)?.nome || 'Funcionária';
                  const cur = gruposMap.get(fid) || { id: fid, nome, totalPecas: 0, totalValor: 0, itens: [] };
                  cur.totalPecas += Number(prod.quantidade || 0);
                  cur.totalValor += Number(prod.quantidade || 0) * Number(prod.modelo?.valor_dobra || 0);
                  cur.itens.push(prod);
                  gruposMap.set(fid, cur);
                });
                const grupos = Array.from(gruposMap.values()).sort((a, b) => b.totalPecas - a.totalPecas);
                return (
                  <div className="space-y-3">
                    {grupos.map((g) => (
                      <div key={g.id} className="rounded-lg border p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-semibold text-sm">{g.nome}</p>
                            <p className="text-xs text-muted-foreground">{g.itens.length} lançamento(s)</p>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-sm">{g.totalPecas} un</p>
                            <p className="text-xs text-success font-medium">R$ {g.totalValor.toFixed(2)}</p>
                          </div>
                        </div>
                        <div className="space-y-1.5 pt-2 border-t">
                          {g.itens.slice(0, 5).map((prod: any) => (
                            <div key={prod.id} className="flex items-center justify-between text-xs text-muted-foreground">
                              <span>
                                {format(new Date(prod.data), 'dd/MM/yyyy')} • <strong className="text-foreground">{prod.modelo?.nome}</strong>
                                {prod.lote && ` • ${(prod.lote as any).descricao || `Lote ${prod.lote.semana.toString().padStart(2, '0')}`}`}
                              </span>
                              <span>{prod.quantidade} un (R$ {(prod.quantidade * (prod.modelo?.valor_dobra || 0)).toFixed(2)})</span>
                            </div>
                          ))}
                          {g.itens.length > 5 && (
                            <p className="text-[11px] text-muted-foreground">+ {g.itens.length - 5} lançamento(s) anteriores</p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              }
              const visiveis = mostrarTodos ? filtradas : filtradas.slice(0, 10);
              return (
                <div className="space-y-3">
                  {visiveis.map((prod) => (
                    <div
                      key={prod.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div>
                        <p className="font-medium">{prod.modelo?.nome}</p>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(prod.data), 'dd/MM/yyyy')}
                          {prod.lote && ` • ${(prod.lote as any).descricao || `Lote ${prod.lote.semana.toString().padStart(2, '0')}`}`}
                        </p>
                        {isAdminOrEnc && (
                          <p className="text-xs text-primary">
                            {funcionariasDobra.find((f) => f.id === prod.funcionaria_id)?.nome || 'Funcionária'}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{prod.quantidade} un</p>
                        <p className="text-sm text-success">
                          R$ {(prod.quantidade * (prod.modelo?.valor_dobra || 0)).toFixed(2)}
                        </p>
                      </div>
                    </div>
                  ))}
                  {filtradas.length > 10 && (
                    <div className="pt-1 text-center">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setMostrarTodos(!mostrarTodos)}
                      >
                        {mostrarTodos ? 'Mostrar menos' : `Ver todos (${filtradas.length})`}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}