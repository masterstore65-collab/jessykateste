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
import { Loader2, Plus, Scissors } from 'lucide-react';
import { format } from 'date-fns';

export default function ProducaoCostura() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [modeloId, setModeloId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [costureiraId, setCostureiraId] = useState('');

  const isEncarregada = role === 'encarregada';

  // Buscar costureiras da equipe (para encarregada)
  const { data: costureiras = [] } = useQuery({
    queryKey: ['costureiras-equipe', user?.id, role],
    queryFn: async () => {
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
    enabled: !!user && isEncarregada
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
    queryKey: ['producao-costura', queryUserId, isEncarregada ? membroIds : null],
    queryFn: async () => {
      let query = supabase
        .from('producao_costura')
        .select(`
          *,
          modelo:modelos_avental(nome, valor_costura),
          lote:lotes(numero, semana, ano)
        `)
        .order('data', { ascending: false })
        .limit(20);

      if (role === 'costureira') {
        query = query.eq('costureira_id', user?.id);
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
    enabled: role === 'costureira' ? !!user?.id : (isEncarregada && !!membroIds),
  });

  const mutation = useMutation({
    mutationFn: async (values: { data: string; modelo_id: string; lote_id: string | null; quantidade: number; observacoes: string; costureira_id: string }) => {
      const { error } = await supabase.from('producao_costura').insert({
        costureira_id: values.costureira_id,
        modelo_id: values.modelo_id,
        lote_id: values.lote_id || null,
        data: values.data,
        quantidade: values.quantidade,
        observacoes: values.observacoes || null,
        created_by: user?.id,
      });
      if (error) throw error;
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
                          Lote {lote.semana.toString().padStart(2, '0')}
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
                          {modelo.nome} (R$ {modelo.valor_costura.toFixed(2)})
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
          <CardHeader>
          <CardTitle>{isEncarregada ? 'Produção da Equipe' : 'Últimos Registros'}</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingProducoes ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : producoes?.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">
                Nenhum registro encontrado
              </p>
            ) : (
              <div className="space-y-3">
                {producoes?.map((prod: any) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div>
                      <p className="font-medium">{prod.modelo?.nome}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(prod.data), 'dd/MM/yyyy')}
                        {prod.lote && ` • Lote ${prod.lote.semana.toString().padStart(2, '0')}`}
                      </p>
                      {isEncarregada && (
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
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}

