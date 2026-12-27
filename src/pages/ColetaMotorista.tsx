import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { Loader2, Truck, Plus, Package, MapPin, User, Calendar, ArrowDown, ArrowUp, CheckCircle } from 'lucide-react';
import { useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { sendWhatsAppMessage } from '@/lib/whatsappApi';

type TipoOperacao = 'entrega' | 'retirada';

export default function ColetaMotorista() {
  const { user, role, loading: authLoading } = useAuth();
  const queryClient = useQueryClient();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [tipoOperacao, setTipoOperacao] = useState<TipoOperacao>('retirada');
  const [formData, setFormData] = useState({
    funcionario_id: '',
    bairro_id: '',
    quantidade: '',
    observacoes: '',
  });

  // Buscar funcionários (costureiras e funcionárias de dobra)
  const { data: funcionarios } = useQuery({
    queryKey: ['funcionarios-coleta'],
    queryFn: async () => {
      const { data: profiles, error: profilesError } = await supabase
        .from('profiles')
        .select('*')
        .order('nome');
      if (profilesError) throw profilesError;

      const { data: roles, error: rolesError } = await supabase
        .from('user_roles')
        .select('*')
        .in('role', ['costureira', 'funcionaria_dobra', 'encarregada']);
      if (rolesError) throw rolesError;

      const roleUserIds = new Set(roles.map(r => r.user_id));
      return profiles.filter(p => roleUserIds.has(p.id));
    },
  });

  // Buscar bairros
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

  // Buscar registros do motorista
  const { data: registros, isLoading } = useQuery({
    queryKey: ['registros-motorista', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('controle_material')
        .select('*')
        .eq('motorista_id', user?.id)
        .order('data', { ascending: false });
      if (error) throw error;

      // Buscar dados relacionados
      const { data: bairrosData } = await supabase.from('bairros').select('*');
      const { data: profiles } = await supabase.from('profiles').select('*');

      return data.map(registro => ({
        ...registro,
        bairro: bairrosData?.find(b => b.id === registro.bairro_id),
        funcionario: profiles?.find(p => p.id === registro.encarregada_id),
      }));
    },
    enabled: !!user?.id,
  });

  // Pedidos aprovados aguardando entrega/despacho agrupados por Cidade/Bairro
  const { data: pedidosDespacho = [] } = useQuery({
    queryKey: ['motorista-pedidos-despacho'],
    queryFn: async () => {
      const { data: peds, error } = await supabase
        .from('pedidos_material')
        .select('*')
        .in('status', ['aprovado', 'em_rota'])
        .order('urgente', { ascending: false })
        .order('created_at', { ascending: true });
      if (error) throw error;

      const [{ data: profilesData }, { data: bairrosData }] = await Promise.all([
        supabase.from('profiles').select('id, nome, telefone, bairro_id, endereco'),
        supabase.from('bairros').select('id, nome, cidade'),
      ]);

      const profMap = new Map(profilesData?.map(p => [p.id, p]) || []);
      const bMap = new Map(bairrosData?.map(b => [b.id, b]) || []);

      return (peds || [])
        .map((p: any) => {
          const prof = profMap.get(p.solicitante_id);
          const b = prof?.bairro_id ? bMap.get(prof.bairro_id) : null;
          const rota = b ? `${b.cidade || 'Cidade'} — ${b.nome}` : 'Sem bairro definido';
          return {
            ...p,
            solicitante_nome: prof?.nome || 'Solicitante',
            solicitante_telefone: prof?.telefone || null,
            endereco: prof?.endereco || null,
            rota,
          };
        })
        .sort((a: any, b: any) => a.rota.localeCompare(b.rota, 'pt-BR'));
    },
    enabled: !!user?.id,
  });

  const confirmarEntregaPedidoMutation = useMutation({
    mutationFn: async (pedido: any) => {
      const { error } = await supabase
        .from('pedidos_material')
        .update({
          status: 'entregue',
          respondido_por: user?.id,
          respondido_em: new Date().toISOString(),
        } as any)
        .eq('id', pedido.id);
      if (error) throw error;

      if (pedido.solicitante_telefone) {
        const firstName = (pedido.solicitante_nome || '').split(' ')[0] || 'Colega';
        await sendWhatsAppMessage(
          pedido.solicitante_telefone,
          `🚚 *Material Entregue!*\n\nOlá, *${firstName}*! Seu pedido (*${pedido.descricao}* — Qtd: ${pedido.quantidade}) foi entregue pelo motorista.`
        );
      }
    },
    onSuccess: () => {
      toast.success('Entrega confirmada!');
      queryClient.invalidateQueries({ queryKey: ['motorista-pedidos-despacho'] });
    },
    onError: () => toast.error('Erro ao confirmar entrega'),
  });

  const registrarOperacaoMutation = useMutation({
    mutationFn: async (data: typeof formData & { tipo: TipoOperacao }) => {
      // Buscar bairro_id do funcionário se não selecionado
      let bairroId = data.bairro_id;
      
      if (!bairroId && data.funcionario_id) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.funcionario_id)
          .single();
        bairroId = (profile as any)?.bairro_id || '';
      }

      if (!bairroId) {
        throw new Error('Selecione um bairro ou um funcionário com bairro cadastrado');
      }

      const quantidade = parseInt(data.quantidade) || 0;
      
      const { error } = await supabase
        .from('controle_material')
        .insert({
          bairro_id: bairroId,
          encarregada_id: data.funcionario_id || null,
          motorista_id: user?.id,
          quantidade_recolhida: data.tipo === 'retirada' ? quantidade : 0,
          quantidade_entregue: data.tipo === 'entrega' ? quantidade : 0,
          observacoes: data.observacoes || null,
          data: new Date().toISOString().split('T')[0],
        } as any);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registros-motorista'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      toast.success(tipoOperacao === 'entrega' ? 'Entrega registrada!' : 'Retirada registrada!');
      resetForm();
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao registrar operação');
    },
  });

  const resetForm = () => {
    setFormData({
      funcionario_id: '',
      bairro_id: '',
      quantidade: '',
      observacoes: '',
    });
    setIsDialogOpen(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.quantidade || parseInt(formData.quantidade) <= 0) {
      toast.error('Informe a quantidade');
      return;
    }
    if (!formData.bairro_id && !formData.funcionario_id) {
      toast.error('Selecione um bairro ou funcionário');
      return;
    }
    registrarOperacaoMutation.mutate({ ...formData, tipo: tipoOperacao });
  };

  // Atualizar bairro automaticamente quando selecionar funcionário
  const handleFuncionarioChange = (funcionarioId: string) => {
    setFormData(prev => ({ ...prev, funcionario_id: funcionarioId }));
    
    const funcionario = funcionarios?.find(f => f.id === funcionarioId);
    if (funcionario && (funcionario as any).bairro_id) {
      setFormData(prev => ({ ...prev, bairro_id: (funcionario as any).bairro_id }));
    }
  };

  const openDialog = (tipo: TipoOperacao) => {
    setTipoOperacao(tipo);
    setIsDialogOpen(true);
  };

  // Calcular totais do dia
  const hoje = new Date().toISOString().split('T')[0];
  const registrosHoje = registros?.filter(r => r.data === hoje) || [];
  const totalEntregueHoje = registrosHoje.reduce((sum, r) => sum + r.quantidade_entregue, 0);
  const totalRetiradoHoje = registrosHoje.reduce((sum, r) => sum + r.quantidade_recolhida, 0);
  const bairrosVisitadosHoje = new Set(registrosHoje.map(r => r.bairro_id)).size;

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

  const allowedRoles = ['admin', 'motorista'];
  if (role && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Controle de Material" subtitle="Entregas e retiradas" />

      <main className="container py-6 space-y-6">
        {/* Resumo */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowDown className="h-4 w-4 text-green-600" />
                Entregue Hoje
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-green-600">
                {totalEntregueHoje.toLocaleString()}
              </p>
              <p className="text-sm text-muted-foreground">unidades</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ArrowUp className="h-4 w-4 text-blue-600" />
                Retirado Hoje
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-blue-600">
                {totalRetiradoHoje.toLocaleString()}
              </p>
              <p className="text-sm text-muted-foreground">unidades</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Truck className="h-4 w-4 text-primary" />
                Operações Hoje
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">
                {registrosHoje.length}
              </p>
              <p className="text-sm text-muted-foreground">registros</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <MapPin className="h-4 w-4 text-primary" />
                Bairros Visitados
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">
                {bairrosVisitadosHoje}
              </p>
              <p className="text-sm text-muted-foreground">hoje</p>
            </CardContent>
          </Card>
        </div>

        {/* Ações rápidas */}
        <div className="flex gap-3 flex-wrap">
          <Button onClick={() => openDialog('entrega')} className="bg-green-600 hover:bg-green-700">
            <ArrowDown className="h-4 w-4 mr-2" />
            Registrar Entrega
          </Button>
          <Button onClick={() => openDialog('retirada')} variant="default">
            <ArrowUp className="h-4 w-4 mr-2" />
            Registrar Retirada
          </Button>
        </div>

        {/* Roteiro de Entregas Aprovadas (Agrupado por Cidade/Bairro) */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-5 w-5 text-amber-600" />
              Roteiro de Entregas (Aguardando Despacho)
              {pedidosDespacho.length > 0 && (
                <Badge className="bg-amber-600 text-white ml-2">{pedidosDespacho.length}</Badge>
              )}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {pedidosDespacho.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">
                Nenhuma entrega pendente de despacho no momento.
              </p>
            ) : (
              pedidosDespacho.map((ped: any) => (
                <div key={ped.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border rounded-lg p-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="outline" className="font-semibold">{ped.rota}</Badge>
                      {ped.urgente && <Badge variant="destructive">Urgente</Badge>}
                    </div>
                    <p className="font-medium text-sm">{ped.descricao} • Qtd: {ped.quantidade}</p>
                    <p className="text-xs text-muted-foreground">
                      <User className="h-3 w-3 inline mr-1" />
                      {ped.solicitante_nome}
                      {ped.endereco ? ` — ${ped.endereco}` : ''}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5 shrink-0"
                    onClick={() => confirmarEntregaPedidoMutation.mutate(ped)}
                    disabled={confirmarEntregaPedidoMutation.isPending}
                  >
                    <CheckCircle className="h-4 w-4" />
                    Confirmar Entrega
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Dialog para registrar operação */}
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                {tipoOperacao === 'entrega' ? (
                  <>
                    <ArrowDown className="h-5 w-5 text-green-600" />
                    Registrar Entrega de Material
                  </>
                ) : (
                  <>
                    <ArrowUp className="h-5 w-5 text-blue-600" />
                    Registrar Retirada de Material
                  </>
                )}
              </DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="funcionario">
                  {tipoOperacao === 'entrega' ? 'Para quem está entregando?' : 'De quem está retirando?'}
                </Label>
                <Select
                  value={formData.funcionario_id}
                  onValueChange={handleFuncionarioChange}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione o funcionário" />
                  </SelectTrigger>
                  <SelectContent>
                    {funcionarios?.map((func) => (
                      <SelectItem key={func.id} value={func.id}>
                        {func.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="bairro">Bairro</Label>
                <Select
                  value={formData.bairro_id}
                  onValueChange={(value) => setFormData({ ...formData, bairro_id: value })}
                >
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

              <div className="space-y-2">
                <Label htmlFor="quantidade">
                  Quantidade {tipoOperacao === 'entrega' ? 'Entregue' : 'Retirada'}
                </Label>
                <Input
                  id="quantidade"
                  type="number"
                  min="1"
                  value={formData.quantidade}
                  onChange={(e) => setFormData({ ...formData, quantidade: e.target.value })}
                  placeholder="Quantidade de peças"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="observacoes">Observações (opcional)</Label>
                <Textarea
                  id="observacoes"
                  value={formData.observacoes}
                  onChange={(e) => setFormData({ ...formData, observacoes: e.target.value })}
                  placeholder="Alguma observação..."
                  rows={2}
                />
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancelar
                </Button>
                <Button 
                  type="submit" 
                  disabled={registrarOperacaoMutation.isPending}
                  className={tipoOperacao === 'entrega' ? 'bg-green-600 hover:bg-green-700' : ''}
                >
                  {registrarOperacaoMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : null}
                  Registrar {tipoOperacao === 'entrega' ? 'Entrega' : 'Retirada'}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Histórico */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Histórico de Operações
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : !registros || registros.length === 0 ? (
              <p className="text-muted-foreground text-center py-8">
                Nenhuma operação registrada ainda.
              </p>
            ) : (
              <div className="border rounded-md overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Bairro</TableHead>
                      <TableHead>Funcionário</TableHead>
                      <TableHead className="text-right">Quantidade</TableHead>
                      <TableHead className="hidden md:table-cell">Observações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registros.map((registro) => {
                      const isEntrega = registro.quantidade_entregue > 0;
                      const quantidade = isEntrega ? registro.quantidade_entregue : registro.quantidade_recolhida;
                      
                      return (
                        <TableRow key={registro.id}>
                          <TableCell>
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-muted-foreground" />
                              {format(new Date(registro.data), 'dd/MM/yyyy', { locale: ptBR })}
                            </span>
                          </TableCell>
                          <TableCell>
                            {isEntrega ? (
                              <Badge className="bg-green-100 text-green-700 hover:bg-green-100">
                                <ArrowDown className="h-3 w-3 mr-1" />
                                Entrega
                              </Badge>
                            ) : (
                              <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100">
                                <ArrowUp className="h-3 w-3 mr-1" />
                                Retirada
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-muted-foreground" />
                              {(registro as any).bairro?.nome || '-'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="flex items-center gap-1">
                              <User className="h-3 w-3 text-muted-foreground" />
                              {(registro as any).funcionario?.nome || '-'}
                            </span>
                          </TableCell>
                          <TableCell className="text-right font-semibold">
                            {quantidade.toLocaleString()}
                          </TableCell>
                          <TableCell className="hidden md:table-cell max-w-[200px] truncate">
                            {registro.observacoes || '-'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
