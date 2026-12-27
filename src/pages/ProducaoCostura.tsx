import { useState, useMemo } from 'react';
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
import { Loader2, Plus, Scissors, Search } from 'lucide-react';
import { format } from 'date-fns';
import { registrarAuditoria } from '@/lib/auditoria';

export default function ProducaoCostura() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [modeloId, setModeloId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [costureiraId, setCostureiraId] = useState('');
  const [buscaRegistro, setBuscaRegistro] = useState('');
  const [filtroLote, setFiltroLote] = useState('todos');
  const [filtroCostureira, setFiltroCostureira] = useState('todas');
  const [modoVisao, setModoVisao] = useState<'agrupado' | 'lista'>('agrupado');
  const [mostrarTodos, setMostrarTodos] = useState(false);

  const isEncarregada = role === 'encarregada';
  const isAdmin = role === 'admin';

  // Buscar costureiras (todas para admin, ou da equipe para encarregada)
  const { data: costureiras = [] } = useQuery({
    queryKey: ['costureiras-equipe', user?.id, role],
    queryFn: async () => {
      if (role === 'admin') {
        const { data: roles, error: rolesError } = await supabase
          .from('user_roles')
          .select('user_id')
          .eq('role', 'costureira');
        if (rolesError) throw rolesError;
        if (!roles || roles.length === 0) return [];
        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, nome')
          .in('id', roles.map(r => r.user_id))
          .order('nome');
        if (profilesError) throw profilesError;
        return profiles || [];
      }
      if (role === 'encarregada') {
        // Encarregada vê apenas membros da sua equipe que são costureiras
        const { data: equipe, error: equipeError } = await supabase
          .from('equipes')
          .select('membro_id')
          .eq('encarregada_id', user?.id);
        
        if (equipeError) throw equipeError;
        if (!equipe || equipe.length === 0) return [];

        const membroIds = equipe.map(e => e.membro_id);

        // Filtrar apenas costureiras
        const { data: roles, error: rolesError } = await supabase
          .from('user_roles')
          .select('user_id')
          .eq('role', 'costureira')
          .in('user_id', membroIds);
        
        if (rolesError) throw rolesError;
        if (!roles || roles.length === 0) return [];

        const { data: profiles, error: profilesError } = await supabase
          .from('profiles')
          .select('id, nome')
          .in('id', roles.map(r => r.user_id));
        
        if (profilesError) throw profilesError;
        return profiles || [];
      }
      return [];
    },
    enabled: !!user && (isEncarregada || isAdmin)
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

  // Determinar qual costureira_id usar na query de produções
  const queryUserId = role === 'costureira' ? user?.id : costureiraId || null;

  // Buscar IDs dos membros da equipe para encarregada
  const { data: membroIds } = useQuery({
    queryKey: ['membros-equipe-ids', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('equipes')
        .select('membro_id')
        .eq('encarregada_id', user?.id);
      if (error) throw error;
      return data?.map(e => e.membro_id) || [];
    },
    enabled: isEncarregada && !!user?.id,
  });

  const { data: producoes, isLoading: loadingProducoes } = useQuery({
    queryKey: ['producao-costura', role, queryUserId, isEncarregada ? membroIds : null],
    queryFn: async () => {
      let query = supabase
        .from('producao_costura')
        .select(`
          *,
          modelo:modelos_avental(nome, valor_costura),
          lote:lotes(numero, semana, ano, descricao)
        `)
        .order('data', { ascending: false })
        .limit(200);

      if (role === 'costureira') {
        query = query.eq('costureira_id', user?.id);
      } else if (isAdmin) {
        // Admin vê todas as produções
      } else if (isEncarregada && costureiraId) {
        query = query.eq('costureira_id', costureiraId);
      } else if (isEncarregada && membroIds && membroIds.length > 0) {
        query = query.in('costureira_id', membroIds);
      } else {
        return [];
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: role === 'costureira' ? !!user?.id : isAdmin ? true : (isEncarregada && !!membroIds),
  });

  const mutation = useMutation({
    mutationFn: async (values: { data: string; modelo_id: string; lote_id: string | null; quantidade: number; observacoes: string; costureira_id: string }) => {
      if (values.quantidade <= 0) {
        throw new Error('A quantidade deve ser maior que zero.');
      }

      // Cruzamento com material entregue quando vinculado a um lote
      if (values.lote_id) {
        const [materialRes, costuraRes] = await Promise.all([
          supabase.from('controle_material').select('quantidade_entregue').eq('lote_id', values.lote_id),
          supabase.from('producao_costura').select('quantidade').eq('lote_id', values.lote_id),
        ]);

        if (!materialRes.error && !costuraRes.error) {
          const totalEntregue = materialRes.data?.reduce((s, r) => s + r.quantidade_entregue, 0) || 0;
          const totalJaCosturado = costuraRes.data?.reduce((s, r) => s + r.quantidade, 0) || 0;
          if (totalEntregue > 0 && totalJaCosturado + values.quantidade > totalEntregue) {
            const disponivel = Math.max(0, totalEntregue - totalJaCosturado);
            throw new Error(
              `Quantidade ultrapassa o material entregue neste lote (Entregue: ${totalEntregue}, Já costurado: ${totalJaCosturado}, Saldo: ${disponivel}).`
            );
          }
        }
      }

      const { data: inserted, error } = await supabase
        .from('producao_costura')
        .insert({
          costureira_id: values.costureira_id,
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
          tabela: 'producao_costura',
          registroId: inserted.id,
          campo: 'criacao',
          valorAnterior: null,
          valorNovo: `qtd=${values.quantidade}, costureira=${values.costureira_id}, lote=${values.lote_id || 'avulso'}`,
          alteradoPor: user?.id,
        });
      }
    },
    onSuccess: () => {
      toast.success('Produção registrada com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['producao-costura'] });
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
    
    const targetCostureiraId = role === 'costureira' ? user?.id : costureiraId;
    
    if (!targetCostureiraId) {
      toast.error('Selecione uma costureira');
      return;
    }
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
      costureira_id: targetCostureiraId,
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

  const allowedRoles = ['encarregada', 'costureira'];
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Produção Costura" subtitle="Registrar produção diária" />
      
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
              {/* Seleção de costureira para encarregada/admin */}
              {isEncarregada && (
                <div className="space-y-2">
                  <Label htmlFor="costureira">Costureira *</Label>
                  <Select value={costureiraId} onValueChange={setCostureiraId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a costureira" />
                    </SelectTrigger>
                    <SelectContent>
                      {costureiras.length === 0 ? (
                        <SelectItem value="none" disabled>
                          {role === 'encarregada' 
                            ? 'Nenhuma costureira na sua equipe' 
                            : 'Nenhuma costureira cadastrada'}
                        </SelectItem>
                      ) : (
                        costureiras.map((c) => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.nome}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {role === 'encarregada' && costureiras.length === 0 && (
                    <p className="text-sm text-muted-foreground">
                      Adicione costureiras à sua equipe na página de Equipes.
                    </p>
                  )}
                </div>
              )}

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
                          {` (R$ ${modelo.valor_costura.toFixed(2)})`}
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
                  <Scissors className="h-4 w-4 mr-2" />
                )}
                Registrar Produção
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle>
                {isAdmin ? 'Produção das Costureiras' : isEncarregada ? 'Produção da Equipe' : 'Últimos Registros'}
              </CardTitle>
              {(isAdmin || isEncarregada) && (
                <div className="flex gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={modoVisao === 'agrupado' ? 'default' : 'outline'}
                    className="h-7 text-xs"
                    onClick={() => setModoVisao('agrupado')}
                  >
                    Agrupado por Costureira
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
                <Input
                  value={buscaRegistro}
                  onChange={(e) => setBuscaRegistro(e.target.value)}
                  placeholder="Buscar costureira, modelo ou lote..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              {(isAdmin || isEncarregada) && (
                <Select value={filtroCostureira} onValueChange={setFiltroCostureira}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue placeholder="Todas as costureiras" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as costureiras</SelectItem>
                    {costureiras.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.nome}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Select value={filtroLote} onValueChange={setFiltroLote}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue placeholder="Todos os lotes" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">Todos os lotes</SelectItem>
                  {lotes?.map((lote) => (
                    <SelectItem key={lote.id} value={lote.id}>
                      {(lote as any).descricao || `Lote #${lote.numero}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
                if (filtroLote !== 'todos' && prod.lote_id !== filtroLote) return false;
                if (filtroCostureira !== 'todas' && prod.costureira_id !== filtroCostureira) return false;
                if (!term) return true;
                const costNome = costureiras.find((c) => c.id === prod.costureira_id)?.nome || '';
                const loteDesc = (prod.lote as any)?.descricao || `Lote ${prod.lote?.semana || ''}`;
                return (
                  String(prod.modelo?.nome || '').toLowerCase().includes(term) ||
                  String(loteDesc).toLowerCase().includes(term) ||
                  String(costNome).toLowerCase().includes(term)
                );
              });
              if (filtradas.length === 0) {
                return (
                  <p className="text-center text-muted-foreground py-4">
                    Nenhum registro encontrado
                  </p>
                );
              }
              if ((isAdmin || isEncarregada) && modoVisao === 'agrupado') {
                const gruposMap = new Map<string, { id: string; nome: string; totalPecas: number; totalValor: number; itens: any[] }>();
                filtradas.forEach((prod: any) => {
                  const cid = prod.costureira_id || 'sem-id';
                  const nome = costureiras.find((c) => c.id === cid)?.nome || 'Costureira';
                  const cur = gruposMap.get(cid) || { id: cid, nome, totalPecas: 0, totalValor: 0, itens: [] };
                  cur.totalPecas += Number(prod.quantidade || 0);
                  cur.totalValor += Number(prod.quantidade || 0) * Number(prod.modelo?.valor_costura || 0);
                  cur.itens.push(prod);
                  gruposMap.set(cid, cur);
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
                              <span>{prod.quantidade} un (R$ {(prod.quantidade * (prod.modelo?.valor_costura || 0)).toFixed(2)})</span>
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
                  {visiveis.map((prod: any) => (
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
                        {(isEncarregada || isAdmin) && (
                          <p className="text-xs text-primary">
                            {costureiras.find(c => c.id === prod.costureira_id)?.nome || 'Costureira'}
                          </p>
                        )}
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{prod.quantidade} un</p>
                        <p className="text-sm text-success">
                          R$ {(prod.quantidade * (prod.modelo?.valor_costura || 0)).toFixed(2)}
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

