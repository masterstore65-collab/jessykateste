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
import { toast } from 'sonner';
import { Loader2, Plus, AlertTriangle } from 'lucide-react';
import { format } from 'date-fns';

const MOTIVOS = [
  { value: 'defeito_tecido', label: 'Defeito no Tecido' },
  { value: 'erro_costura', label: 'Erro de Costura' },
  { value: 'erro_corte', label: 'Erro de Corte' },
  { value: 'danificado_transporte', label: 'Danificado no Transporte' },
  { value: 'extravio', label: 'Extravio' },
  { value: 'erro_dobra', label: 'Erro na Dobra' },
  { value: 'outro_aprovado', label: 'Outro (Aprovado)' },
];

const ETAPAS = [
  { value: 'costura', label: 'Costura' },
  { value: 'dobra', label: 'Dobra' },
];

export default function Perdas() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [modeloId, setModeloId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [etapa, setEtapa] = useState<'costura' | 'dobra'>('costura');
  const [motivo, setMotivo] = useState('');
  const [responsavelId, setResponsavelId] = useState('');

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

  const { data: funcionarios } = useQuery({
    queryKey: ['funcionarios'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nome')
        .order('nome');
      if (error) throw error;
      return data;
    },
  });

  const { data: perdas, isLoading: loadingPerdas } = useQuery({
    queryKey: ['perdas'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('perdas')
        .select(`
          *,
          modelo:modelos_avental(nome)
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
      modelo_id: string;
      quantidade: number;
      etapa: 'costura' | 'dobra';
      motivo: string;
      responsavel_id: string;
    }) => {
      const { error } = await supabase.from('perdas').insert({
        modelo_id: values.modelo_id || null,
        data: values.data,
        quantidade: values.quantidade,
        etapa: values.etapa,
        motivo: values.motivo as any,
        responsavel_id: values.responsavel_id,
        created_by: user?.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Perda registrada com sucesso!');
      queryClient.invalidateQueries({ queryKey: ['perdas'] });
      setModeloId('');
      setQuantidade('');
      setMotivo('');
      setResponsavelId('');
    },
    onError: (error) => {
      toast.error('Erro ao registrar: ' + error.message);
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quantidade || !motivo || !responsavelId) {
      toast.error('Preencha todos os campos obrigatórios');
      return;
    }
    mutation.mutate({
      data,
      modelo_id: modeloId,
      quantidade: parseInt(quantidade),
      etapa,
      motivo,
      responsavel_id: responsavelId,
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
      <PageHeader title="Perdas" subtitle="Registrar material perdido" />
      
      <main className="container py-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5" />
              Registrar Perda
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
                  <Label htmlFor="etapa">Etapa *</Label>
                  <Select value={etapa} onValueChange={(v) => setEtapa(v as 'costura' | 'dobra')}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione a etapa" />
                    </SelectTrigger>
                    <SelectContent>
                      {ETAPAS.map((e) => (
                        <SelectItem key={e.value} value={e.value}>
                          {e.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="modelo">Modelo</Label>
                  <Select value={modeloId} onValueChange={setModeloId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione (opcional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {modelos?.map((modelo) => (
                        <SelectItem key={modelo.id} value={modelo.id}>
                          {modelo.nome}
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
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="motivo">Motivo *</Label>
                  <Select value={motivo} onValueChange={setMotivo}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione o motivo" />
                    </SelectTrigger>
                    <SelectContent>
                      {MOTIVOS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="responsavel">Responsável *</Label>
                  <Select value={responsavelId} onValueChange={setResponsavelId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {funcionarios?.map((f) => (
                        <SelectItem key={f.id} value={f.id}>
                          {f.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <Button type="submit" variant="destructive" className="w-full" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <AlertTriangle className="h-4 w-4 mr-2" />
                )}
                Registrar Perda
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Últimas Perdas</CardTitle>
          </CardHeader>
          <CardContent>
            {loadingPerdas ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : perdas?.length === 0 ? (
              <p className="text-center text-muted-foreground py-4">
                Nenhum registro encontrado
              </p>
            ) : (
              <div className="space-y-3">
                {perdas?.map((perda) => (
                  <div
                    key={perda.id}
                    className="flex items-center justify-between rounded-lg border border-destructive/30 bg-destructive/5 p-3"
                  >
                    <div>
                      <p className="font-medium">{perda.modelo?.nome || 'Sem modelo'}</p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(perda.data), 'dd/MM/yyyy')} • {ETAPAS.find(e => e.value === perda.etapa)?.label}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-destructive">{perda.quantidade} un</p>
                      <p className="text-xs text-muted-foreground">
                        {MOTIVOS.find(m => m.value === perda.motivo)?.label}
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
