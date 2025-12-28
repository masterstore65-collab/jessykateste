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
import { Loader2, Plus, Truck, Package2 } from 'lucide-react';
import { format } from 'date-fns';

export default function ControleMaterial() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [bairroId, setBairroId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidadeEntregue, setQuantidadeEntregue] = useState('');
  const [quantidadeRecolhida, setQuantidadeRecolhida] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [novoLoteDesc, setNovoLoteDesc] = useState('');

  const { data: bairros } = useQuery({
    queryKey: ['bairros'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('bairros')
        .select('*')
        .eq('ativo', true)
        .order('nome');
      if (error) throw error;
      return data;
    },
  });

  const { data: lotes, refetch: refetchLotes } = useQuery({
    queryKey: ['lotes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lotes')
        .select('*')
        .order('ano', { ascending: false })
        .order('semana', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const { data: registros, isLoading: loadingRegistros } = useQuery({
    queryKey: ['controle-material'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('controle_material')
        .select(`
          *,
          bairro:bairros(nome),
          lote:lotes(numero, semana, ano)
        `)
        .order('data', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });

  const criarLoteMutation = useMutation({
    mutationFn: async (descricao: string) => {
      const { data, error } = await supabase.from('lotes').insert({
        descricao: descricao || null,
        created_by: user?.id,
      }).select().single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      toast.success(`Semana ${data.semana}/${data.ano} criada!`);
      refetchLotes();
      setLoteId(data.id);
      setNovoLoteDesc('');
    },
    onError: (error) => {
      toast.error('Erro ao criar lote: ' + error.message);
    },
  });

  const mutation = useMutation({
    mutationFn: async (values: {
      data: string;
      bairro_id: string;
      lote_id: string | null;
      quantidade_entregue: number;
      quantidade_recolhida: number;
      observacoes: string;
    }) => {
      const { error } = await supabase.from('controle_material').insert({
        bairro_id: values.bairro_id,
        lote_id: values.lote_id || null,
        data: values.data,
        quantidade_entregue: values.quantidade_entregue,
        quantidade_recolhida: values.quantidade_recolhida,
        observacoes: values.observacoes || null,
        encarregada_id: user?.id,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Registro salvo com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['controle-material'] });
      setBairroId('');
      setLoteId('');
      setQuantidadeEntregue('');
      setQuantidadeRecolhida('');
      setObservacoes('');
    },
    onError: (error) => {
      toast.error('Erro ao salvar: ' + error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bairroId) {
      toast.error('Selecione o bairro');
      return;
    }
    mutation.mutate({
      data,
      bairro_id: bairroId,
      lote_id: loteId || null,
      quantidade_entregue: parseInt(quantidadeEntregue) || 0,
      quantidade_recolhida: parseInt(quantidadeRecolhida) || 0,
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

  const allowedRoles = ['admin', 'encarregada'];
  if (role && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Controle Material" subtitle="Entrega e recolhimento" />
      
      <main className="container py-6 space-y-6">
        {/* Criar novo lote semanal */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package2 className="h-5 w-5" />
              Criar Lote da Semana Atual
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex gap-2">
              <Input
                placeholder="Descrição (opcional)"
                value={novoLoteDesc}
                onChange={(e) => setNovoLoteDesc(e.target.value)}
                className="flex-1"
              />
              <Button 
                onClick={() => criarLoteMutation.mutate(novoLoteDesc)}
                disabled={criarLoteMutation.isPending}
              >
                {criarLoteMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  'Criar Semana'
                )}
              </Button>
            </div>
            <p className="text-sm text-muted-foreground mt-2">
              Cria um lote para a semana {new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} do ano atual
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Registrar Material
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
                          Semana {lote.semana}/{lote.ano} {lote.descricao ? `- ${lote.descricao}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bairro">Bairro *</Label>
                <Select value={bairroId} onValueChange={setBairroId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o bairro" />
                  </SelectTrigger>
                  <SelectContent>
                    {bairros?.map((bairro) => (
                      <SelectItem key={bairro.id} value={bairro.id}>
                        {bairro.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="entregue">Quantidade Entregue</Label>
                  <Input
                    id="entregue"
                    type="number"
                    min="0"
                    value={quantidadeEntregue}
                    onChange={(e) => setQuantidadeEntregue(e.target.value)}
                    placeholder="0"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="recolhida">Quantidade Recolhida</Label>
                  <Input
                    id="recolhida"
                    type="number"
                    min="0"
                    value={quantidadeRecolhida}
                    onChange={(e) => setQuantidadeRecolhida(e.target.value)}
                    placeholder="0"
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
                  <Truck className="h-4 w-4 mr-2" />
                )}
                Salvar Registro
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Últimos Registros</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingRegistros ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : registros?.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">
                Nenhum registro encontrado
              </p>
            ) : (
              <div className="space-y-3">
                {registros?.map((reg) => (
                  <div
                    key={reg.id}
                    className="flex items-center justify-between rounded-lg border p-3"
                  >
                    <div>
                      <p className="font-medium">{reg.bairro?.nome}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(reg.data), 'dd/MM/yyyy')}
                        {reg.lote && ` • Sem ${reg.lote.semana}/${reg.lote.ano}`}
                      </p>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-warning">Entregue: {reg.quantidade_entregue}</p>
                      <p className="text-success">Recolhido: {reg.quantidade_recolhida}</p>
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