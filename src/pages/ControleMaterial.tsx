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
import { Loader2, Plus, Truck, Search } from 'lucide-react';
import { format } from 'date-fns';

export default function ControleMaterial() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [bairroId, setBairroId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [bobinaId, setBobinaId] = useState('');
  const [quantidadeEntregue, setQuantidadeEntregue] = useState('');
  const [quantidadeRecolhida, setQuantidadeRecolhida] = useState('');
  const [observacoes, setObservacoes] = useState('');
  const [buscaRegistro, setBuscaRegistro] = useState('');
  const [mostrarTodos, setMostrarTodos] = useState(false);
  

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

  const { data: lotes } = useQuery({
    queryKey: ['lotes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lotes')
        .select('*')
        .order('semana', { ascending: true });
      if (error) throw error;
      return data;
    },
  });

  const { data: bobinas } = useQuery({
    queryKey: ['bobinas-ativas'],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from('bobinas_tecido')
        .select('*')
        .eq('ativo', true)
        .order('lote_bobina');
      if (error) throw error;
      return data as Array<{ id: string; lote_bobina: string; material: string; cor: string; gramatura: number }>;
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
          lote:lotes(numero, semana, ano, descricao)
        `)
        .order('data', { ascending: false })
        .limit(20);
      if (error) throw error;
      return data;
    },
  });


  const mutation = useMutation({
    mutationFn: async (values: {
      data: string;
      bairro_id: string;
      lote_id: string | null;
      bobina_id: string | null;
      quantidade_entregue: number;
      quantidade_recolhida: number;
      observacoes: string;
    }) => {
      const { error } = await supabase.from('controle_material').insert({
        bairro_id: values.bairro_id,
        lote_id: values.lote_id || null,
        bobina_id: values.bobina_id || null,
        data: values.data,
        quantidade_entregue: values.quantidade_entregue,
        quantidade_recolhida: values.quantidade_recolhida,
        observacoes: values.observacoes || null,
        encarregada_id: user?.id,
        created_by: user?.id,
      } as any);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Registro salvo com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['controle-material'] });
      setBairroId('');
      setLoteId('');
      setBobinaId('');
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
      bobina_id: bobinaId || null,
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

  const allowedRoles = ['encarregada'];
  if (!role || !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Controle Material" subtitle="Entrega e recolhimento" />
      
      <main className="container py-6 space-y-6">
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
                          Lote {lote.semana.toString().padStart(2, '0')} {lote.descricao ? `- ${lote.descricao}` : ''}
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
                        {bairro.cidade ? `${bairro.cidade} — ${bairro.nome}` : bairro.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bobina">Lote da Bobina (opcional)</Label>
                <Select value={bobinaId} onValueChange={setBobinaId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione a bobina de tecido" />
                  </SelectTrigger>
                  <SelectContent>
                    {bobinas?.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.lote_bobina} ({b.material} {b.cor} {b.gramatura}g)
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
          <CardHeader className="space-y-3">
            <CardTitle>Últimos Registros</CardTitle>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={buscaRegistro}
                onChange={(e) => setBuscaRegistro(e.target.value)}
                placeholder="Buscar por bairro ou lote..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </CardHeader>
          <CardContent>
            {loadingRegistros ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : (() => {
              const term = buscaRegistro.trim().toLowerCase();
              const filtrados = (registros || []).filter((reg: any) => {
                if (!term) return true;
                const loteDesc = (reg.lote as any)?.descricao || `Lote ${reg.lote?.semana || ''}`;
                return (
                  String(reg.bairro?.nome || '').toLowerCase().includes(term) ||
                  String(loteDesc).toLowerCase().includes(term)
                );
              });
              const visiveis = mostrarTodos ? filtrados : filtrados.slice(0, 10);
              if (filtrados.length === 0) {
                return (
                  <p className="text-center text-muted-foreground py-4">
                    Nenhum registro encontrado
                  </p>
                );
              }
              return (
                <div className="space-y-3">
                  {visiveis.map((reg) => (
                    <div
                      key={reg.id}
                      className="flex items-center justify-between rounded-lg border p-3"
                    >
                      <div>
                        <p className="font-medium">{reg.bairro?.nome}</p>
                        <p className="text-sm text-muted-foreground">
                          {format(new Date(reg.data), 'dd/MM/yyyy')}
                          {reg.lote && ` • ${(reg.lote as any).descricao || `Lote ${reg.lote.semana.toString().padStart(2, '0')}`}`}
                        </p>
                      </div>
                      <div className="text-right text-sm">
                        <p className="text-warning">Entregue: {reg.quantidade_entregue}</p>
                        <p className="text-success">Recolhido: {reg.quantidade_recolhida}</p>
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
      </main>
    </div>
  );
}