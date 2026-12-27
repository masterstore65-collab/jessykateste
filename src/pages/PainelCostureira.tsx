import { useState, useMemo } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { sendWhatsAppMessage } from '@/lib/whatsappApi';
import { 
  Loader2, 
  Plus, 
  Scissors, 
  DollarSign, 
  Package, 
  TrendingUp, 
  Calendar,
  AlertCircle,
  CheckCircle,
  Clock,
  Send,
  MessageCircle,
  Pencil,
  Trash2
} from 'lucide-react';
import { format, startOfMonth, endOfMonth, startOfWeek, endOfWeek } from 'date-fns';
import { ptBR } from 'date-fns/locale';

export default function PainelCostureira() {
  const { user, role, profile, loading: authLoading } = useAuth();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const defaultTab = searchParams.get('tab') || 'registrar';
  
  // Form states
  const [data, setData] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [modeloId, setModeloId] = useState('');
  const [loteId, setLoteId] = useState('');
  const [quantidade, setQuantidade] = useState('');
  const [observacoes, setObservacoes] = useState('');
  
  // Material request states
  const [isRequestDialogOpen, setIsRequestDialogOpen] = useState(false);
  const [showSuccessDialog, setShowSuccessDialog] = useState(false);
  const [lastRequest, setLastRequest] = useState<{ descricao: string; quantidade: string; urgente: boolean } | null>(null);
  const [requestForm, setRequestForm] = useState({
    tipoMaterial: '',
    modeloId: '',
    descricao: '',
    quantidade: '1',
    urgente: false,
    observacoes: '',
  });

  const tiposMaterial = [
    { value: 'fio', label: 'Fio' },
    { value: 'lastex', label: 'Lastex' },
    { value: 'tira', label: 'Tira' },
    { value: 'avental', label: 'Avental' },
  ];
  const [editingPedido, setEditingPedido] = useState<any>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    descricao: '',
    quantidade: '1',
    urgente: false,
    observacoes: '',
  });

  // Queries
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
    queryKey: ['minha-producao', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('producao_costura')
        .select(`
          *,
          modelo:modelos_avental(nome, valor_costura)
        `)
        .eq('costureira_id', user?.id)
        .order('data', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  const { data: meusPedidos, isLoading: loadingPedidos } = useQuery({
    queryKey: ['meus-pedidos', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pedidos_material')
        .select('*')
        .eq('solicitante_id', user?.id)
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user?.id,
  });

  // Lotes recebidos pela costureira (com saldo pendente para entregar)
  const { data: minhasAlocacoesLote = [] } = useQuery({
    queryKey: ['minhas-alocacoes-lote', user?.id, meusPedidos],
    queryFn: async () => {
      const pedidoIds = (meusPedidos || [])
        .filter((p: any) => ['aprovado', 'em_rota', 'entregue'].includes(p.status))
        .map((p: any) => p.id);
      if (pedidoIds.length === 0) return [];
      const { data, error } = await (supabase as any)
        .from('pedidos_material_lotes')
        .select('*')
        .in('pedido_id', pedidoIds);
      if (error) return [];
      return data as Array<{ lote_id: string; qtd_fardos: number; qtd_pecas: number }>;
    },
    enabled: !!user?.id && !!meusPedidos,
  });

  const meusLotesPendentes = useMemo(() => {
    const map = new Map<string, { loteId: string; loteNome: string; fardos: number; enviado: number; costurado: number; pendente: number }>();
    const loteDescMap = new Map((lotes || []).map((l) => [l.id, l.descricao || `Lote #${l.numero}`]));

    minhasAlocacoesLote.forEach((a) => {
      const cur = map.get(a.lote_id) || {
        loteId: a.lote_id,
        loteNome: loteDescMap.get(a.lote_id) || 'Lote',
        fardos: 0,
        enviado: 0,
        costurado: 0,
        pendente: 0,
      };
      cur.fardos += Number(a.qtd_fardos || 0);
      cur.enviado += Number(a.qtd_pecas || 0);
      map.set(a.lote_id, cur);
    });

    (producoes || []).forEach((p: any) => {
      if (p.lote_id && map.has(p.lote_id)) {
        map.get(p.lote_id)!.costurado += Number(p.quantidade || 0);
      }
    });

    map.forEach((item) => {
      item.pendente = Math.max(0, item.enviado - item.costurado);
    });

    return Array.from(map.values());
  }, [minhasAlocacoesLote, producoes, lotes]);

  // Buscar número do WhatsApp do admin
  const { data: whatsappConfig } = useQuery({
    queryKey: ['whatsapp-config'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('configuracoes')
        .select('valor')
        .eq('chave', 'whatsapp_admin')
        .maybeSingle();
      if (error) return null;
      return data?.valor || null;
    },
  });

  // Calculations
  const stats = useMemo(() => {
    if (!producoes) return { hoje: 0, semana: 0, mes: 0, ganhoHoje: 0, ganhoSemana: 0, ganhoMes: 0 };

    const now = new Date();
    const hoje = format(now, 'yyyy-MM-dd');
    const inicioSemana = startOfWeek(now, { weekStartsOn: 1 });
    const fimSemana = endOfWeek(now, { weekStartsOn: 1 });
    const inicioMes = startOfMonth(now);
    const fimMes = endOfMonth(now);

    let quantidadeHoje = 0, quantidadeSemana = 0, quantidadeMes = 0;
    let ganhoHoje = 0, ganhoSemana = 0, ganhoMes = 0;

    producoes.forEach(p => {
      const dataProducao = new Date(p.data);
      const valor = p.quantidade * (p.modelo?.valor_costura || 0);

      if (p.data === hoje) {
        quantidadeHoje += p.quantidade;
        ganhoHoje += valor;
      }
      if (dataProducao >= inicioSemana && dataProducao <= fimSemana) {
        quantidadeSemana += p.quantidade;
        ganhoSemana += valor;
      }
      if (dataProducao >= inicioMes && dataProducao <= fimMes) {
        quantidadeMes += p.quantidade;
        ganhoMes += valor;
      }
    });

    return { 
      hoje: quantidadeHoje, 
      semana: quantidadeSemana, 
      mes: quantidadeMes,
      ganhoHoje,
      ganhoSemana,
      ganhoMes
    };
  }, [producoes]);

  // Mutations
  const registrarProducaoMutation = useMutation({
    mutationFn: async (values: { data: string; modelo_id: string; lote_id: string | null; quantidade: number; observacoes: string }) => {
      const { error } = await supabase.from('producao_costura').insert({
        costureira_id: user?.id,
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
      toast.success('Produção registrada!');
      queryClient.invalidateQueries({ queryKey: ['minha-producao'] });
      setModeloId('');
      setLoteId('');
      setQuantidade('');
      setObservacoes('');
    },
    onError: (error) => {
      toast.error('Erro ao registrar: ' + error.message);
    },
  });

  const solicitarMaterialMutation = useMutation({
    mutationFn: async (values: typeof requestForm) => {
      const isAvental = values.tipoMaterial === 'avental';
      const modeloObj = isAvental ? modelos?.find((m) => m.id === values.modeloId) : null;
      const pecasPorFardo = (modeloObj as any)?.pecas_por_fardo || 240;
      const qtdInput = parseInt(values.quantidade) || 1;
      const totalPecas = isAvental ? qtdInput * pecasPorFardo : qtdInput;

      const modeloDesc = modeloObj
        ? `${modeloObj.nome}${modeloObj.gramatura ? ` (${modeloObj.gramatura}g)` : ''} — ${qtdInput} fardo(s) (${totalPecas} pçs)`
        : '';

      const descricaoCompleta = isAvental
        ? `Avental: ${modeloDesc}${values.descricao ? ` - ${values.descricao}` : ''}`
        : values.tipoMaterial
        ? `${tiposMaterial.find(t => t.value === values.tipoMaterial)?.label || values.tipoMaterial}${values.descricao ? ` - ${values.descricao}` : ''}`
        : values.descricao;

      const { error } = await supabase.from('pedidos_material').insert({
        solicitante_id: user?.id,
        modelo_id: modeloObj?.id || null,
        descricao: descricaoCompleta,
        qtd_fardos_solicitados: isAvental ? qtdInput : null,
        quantidade: totalPecas,
        urgente: values.urgente,
        observacoes: values.observacoes || null,
      } as any);
      if (error) throw error;

      // Notifica automaticamente o WhatsApp do Admin (se configurado)
      if (whatsappConfig) {
        const urgenciaTxt = values.urgente ? '🚨 *URGENTE*\n' : '';
        await sendWhatsAppMessage(
          whatsappConfig,
          `📦 *Novo Pedido de Material!*\n` +
            urgenciaTxt +
            `👩 *Solicitante:* ${profile?.nome || user?.email}\n` +
            `🧵 *Material:* ${descricaoCompleta}\n` +
            (isAvental
              ? `📦 *Fardos solicitados:* ${qtdInput} (${totalPecas} aventais)\n`
              : `🔢 *Quantidade:* ${qtdInput}\n`) +
            (values.observacoes ? `📝 *Obs:* ${values.observacoes}\n` : '') +
            `\nAcesse o painel para aprovar (total ou parcial) e definir os lotes.`
        );
      }

      return { ...values, descricao: descricaoCompleta };
    },
    onSuccess: (values) => {
      queryClient.invalidateQueries({ queryKey: ['meus-pedidos'] });
      setLastRequest({ descricao: values.descricao, quantidade: values.quantidade, urgente: values.urgente });
      setRequestForm({ tipoMaterial: '', modeloId: '', descricao: '', quantidade: '1', urgente: false, observacoes: '' });
      setIsRequestDialogOpen(false);
      setShowSuccessDialog(true);
    },
    onError: (error) => {
      toast.error('Erro ao enviar pedido: ' + error.message);
    },
  });

  const editarPedidoMutation = useMutation({
    mutationFn: async (values: { id: string; descricao: string; quantidade: number; urgente: boolean; observacoes: string }) => {
      const { error } = await supabase
        .from('pedidos_material')
        .update({
          descricao: values.descricao,
          quantidade: values.quantidade,
          urgente: values.urgente,
          observacoes: values.observacoes || null,
        })
        .eq('id', values.id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Pedido atualizado!');
      queryClient.invalidateQueries({ queryKey: ['meus-pedidos'] });
      setIsEditDialogOpen(false);
      setEditingPedido(null);
    },
    onError: (error) => {
      toast.error('Erro ao atualizar: ' + error.message);
    },
  });

  const deletarPedidoMutation = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('pedidos_material')
        .delete()
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Pedido excluído!');
      queryClient.invalidateQueries({ queryKey: ['meus-pedidos'] });
    },
    onError: (error) => {
      toast.error('Erro ao excluir: ' + error.message);
    },
  });

  const handleSendWhatsApp = () => {
    if (!whatsappConfig || !lastRequest) return;
    
    const userName = profile?.nome || 'Costureira';
    
    const urgenciaText = lastRequest.urgente ? '🚨 *URGENTE*\n' : '';
    const message = `${urgenciaText}📦 *Pedido de Material*\n\n👤 De: ${userName}\n📋 Material: ${lastRequest.descricao}\n🔢 Quantidade: ${lastRequest.quantidade}\n\n_Enviado pelo Sistema de Gestão_`;
    
    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${whatsappConfig}&text=${encodedMessage}`;
    
    window.open(whatsappUrl, '_blank');
    setShowSuccessDialog(false);
    toast.success('WhatsApp aberto!');
  };

  const handleSubmitProducao = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modeloId || !quantidade) {
      toast.error('Preencha modelo e quantidade');
      return;
    }
    registrarProducaoMutation.mutate({
      data,
      modelo_id: modeloId,
      lote_id: loteId || null,
      quantidade: parseInt(quantidade),
      observacoes,
    });
  };

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestForm.tipoMaterial) {
      toast.error('Selecione o tipo de material');
      return;
    }
    solicitarMaterialMutation.mutate(requestForm);
  };

  const handleEditPedido = (pedido: any) => {
    setEditingPedido(pedido);
    setEditForm({
      descricao: pedido.descricao,
      quantidade: pedido.quantidade.toString(),
      urgente: pedido.urgente,
      observacoes: pedido.observacoes || '',
    });
    setIsEditDialogOpen(true);
  };

  const handleSubmitEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editForm.descricao || !editingPedido) {
      toast.error('Descreva o material necessário');
      return;
    }
    editarPedidoMutation.mutate({
      id: editingPedido.id,
      descricao: editForm.descricao,
      quantidade: parseInt(editForm.quantidade) || 1,
      urgente: editForm.urgente,
      observacoes: editForm.observacoes,
    });
  };

  const handleDeletePedido = (id: string) => {
    if (window.confirm('Tem certeza que deseja excluir este pedido?')) {
      deletarPedidoMutation.mutate(id);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pendente':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200"><Clock className="h-3 w-3 mr-1" />Pendente</Badge>;
      case 'aprovado':
        return <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200"><CheckCircle className="h-3 w-3 mr-1" />Aprovado</Badge>;
      case 'recusado':
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200"><AlertCircle className="h-3 w-3 mr-1" />Recusado</Badge>;
      case 'entregue':
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Package className="h-3 w-3 mr-1" />Entregue</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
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

  if (role !== 'costureira') {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Minha Produção" subtitle="Registre e acompanhe sua produção" />

      <main className="container py-6 space-y-6">
        {/* Cards de resumo */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Scissors className="h-4 w-4 text-primary" />
                Produção Hoje
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{stats.hoje}</p>
              <p className="text-sm text-muted-foreground">peças</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <TrendingUp className="h-4 w-4 text-primary" />
                Esta Semana
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold">{stats.semana}</p>
              <p className="text-sm text-muted-foreground">peças</p>
            </CardContent>
          </Card>

          <Card className="sm:col-span-2 lg:col-span-1">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <DollarSign className="h-4 w-4 text-green-600" />
                Ganhos do Mês
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-3xl font-bold text-green-600">
                R$ {stats.ganhoMes.toFixed(2)}
              </p>
              <p className="text-sm text-muted-foreground">{stats.mes} peças</p>
            </CardContent>
          </Card>
        </div>

        <Tabs defaultValue={defaultTab} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="registrar">Registrar</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
            <TabsTrigger value="material">Material</TabsTrigger>
          </TabsList>

          {/* Tab Registrar */}
          <TabsContent value="registrar" className="space-y-4">
            {meusLotesPendentes.filter((l) => l.pendente > 0).length > 0 && (
              <Card className="border-amber-300 bg-amber-50/40">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-semibold text-amber-900 flex items-center gap-2">
                    <Package className="h-4 w-4 text-amber-700" />
                    Meus Lotes Pendentes de Entrega
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5 text-xs">
                  {meusLotesPendentes
                    .filter((l) => l.pendente > 0)
                    .map((l) => (
                      <div key={l.loteId} className="flex items-center justify-between bg-white border rounded px-3 py-2">
                        <span className="font-semibold">{l.loteNome}</span>
                        <span>
                          Recebido: {l.enviado} pçs • Costurado: {l.costurado} pçs •{' '}
                          <strong className="text-amber-700">Falta entregar: {l.pendente} pçs</strong>
                        </span>
                      </div>
                    ))}
                </CardContent>
              </Card>
            )}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Plus className="h-5 w-5" />
                  Registrar Produção
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmitProducao} className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="data">Data</Label>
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
                      rows={2}
                    />
                  </div>
                  <Button type="submit" className="w-full" disabled={registrarProducaoMutation.isPending}>
                    {registrarProducaoMutation.isPending ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : (
                      <Scissors className="h-4 w-4 mr-2" />
                    )}
                    Registrar Produção
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Prévia do ganho */}
            {modeloId && quantidade && (
              <Card className="mt-4 border-green-200 bg-green-50/50">
                <CardContent className="py-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">Valor estimado:</span>
                    <span className="text-xl font-bold text-green-600">
                      R$ {(parseInt(quantidade) * (modelos?.find(m => m.id === modeloId)?.valor_costura || 0)).toFixed(2)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Tab Histórico */}
          <TabsContent value="historico">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calendar className="h-5 w-5" />
                  Histórico de Produção
                </CardTitle>
                <CardDescription>
                  Seus registros de produção e ganhos
                </CardDescription>
              </CardHeader>
              <CardContent>
                {loadingProducoes ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : !producoes || producoes.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhuma produção registrada
                  </p>
                ) : (
                  <div className="border rounded-md overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Data</TableHead>
                          <TableHead>Modelo</TableHead>
                          <TableHead className="text-right">Qtd</TableHead>
                          <TableHead className="text-right">Valor</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {producoes.map((prod) => (
                          <TableRow key={prod.id}>
                            <TableCell>
                              {format(new Date(prod.data), 'dd/MM/yyyy', { locale: ptBR })}
                            </TableCell>
                            <TableCell>{prod.modelo?.nome || '-'}</TableCell>
                            <TableCell className="text-right">{prod.quantidade}</TableCell>
                            <TableCell className="text-right font-semibold text-green-600">
                              R$ {(prod.quantidade * (prod.modelo?.valor_costura || 0)).toFixed(2)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab Material */}
          <TabsContent value="material">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <Package className="h-5 w-5" />
                    Pedidos de Material
                  </CardTitle>
                  <CardDescription>
                    Solicite materiais que você precisa
                  </CardDescription>
                </div>
                <Dialog open={isRequestDialogOpen} onOpenChange={setIsRequestDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <Plus className="h-4 w-4 mr-2" />
                      Novo Pedido
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Solicitar Material</DialogTitle>
                    </DialogHeader>
                    <form onSubmit={handleSubmitRequest} className="space-y-4">
                      <div className="space-y-2">
                        <Label htmlFor="tipoMaterial">Tipo de Material *</Label>
                        <Select 
                          value={requestForm.tipoMaterial} 
                          onValueChange={(value) => setRequestForm({ ...requestForm, tipoMaterial: value, modeloId: '' })}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Selecione o material" />
                          </SelectTrigger>
                          <SelectContent>
                            {tiposMaterial.map((tipo) => (
                              <SelectItem key={tipo.value} value={tipo.value}>
                                {tipo.label}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {requestForm.tipoMaterial === 'avental' && (
                        <div className="space-y-2">
                          <Label>Modelo de Avental *</Label>
                          <Select
                            value={requestForm.modeloId}
                            onValueChange={(value) => setRequestForm({ ...requestForm, modeloId: value })}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione o modelo e gramatura" />
                            </SelectTrigger>
                            <SelectContent>
                              {modelos?.map((m) => (
                                <SelectItem key={m.id} value={m.id}>
                                  {m.nome}
                                  {m.gramatura ? ` • ${m.gramatura}g` : ''}
                                  {` (${(m as any).pecas_por_fardo || 240} pçs/fardo)`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="descricao">Detalhes (opcional)</Label>
                        <Input
                          id="descricao"
                          value={requestForm.descricao}
                          onChange={(e) => setRequestForm({ ...requestForm, descricao: e.target.value })}
                          placeholder="Ex: cor branca, tamanho específico..."
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="req-quantidade">
                          {requestForm.tipoMaterial === 'avental' ? 'Quantidade de Fardos *' : 'Quantidade'}
                        </Label>
                        <Input
                          id="req-quantidade"
                          type="number"
                          min="1"
                          value={requestForm.quantidade}
                          onChange={(e) => setRequestForm({ ...requestForm, quantidade: e.target.value })}
                        />
                        {requestForm.tipoMaterial === 'avental' && requestForm.modeloId && (() => {
                          const m = modelos?.find((x) => x.id === requestForm.modeloId);
                          const pf = (m as any)?.pecas_por_fardo || 240;
                          const f = parseInt(requestForm.quantidade) || 0;
                          return (
                            <p className="text-xs text-primary font-medium">
                              Total: {f} fardo(s) × {pf} pçs = {(f * pf).toLocaleString('pt-BR')} aventais
                            </p>
                          );
                        })()}
                      </div>
                      <div className="flex items-center space-x-2">
                        <Switch
                          id="urgente"
                          checked={requestForm.urgente}
                          onCheckedChange={(checked) => setRequestForm({ ...requestForm, urgente: checked })}
                        />
                        <Label htmlFor="urgente" className="text-sm">É urgente</Label>
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="req-obs">Observações</Label>
                        <Textarea
                          id="req-obs"
                          value={requestForm.observacoes}
                          onChange={(e) => setRequestForm({ ...requestForm, observacoes: e.target.value })}
                          placeholder="Detalhes adicionais..."
                          rows={2}
                        />
                      </div>
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setIsRequestDialogOpen(false)}>
                          Cancelar
                        </Button>
                        <Button type="submit" disabled={solicitarMaterialMutation.isPending}>
                          {solicitarMaterialMutation.isPending ? (
                            <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          ) : (
                            <Send className="h-4 w-4 mr-2" />
                          )}
                          Enviar Pedido
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {loadingPedidos ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : !meusPedidos || meusPedidos.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Nenhum pedido de material ainda
                  </p>
                ) : (
                  <div className="space-y-3">
                    {meusPedidos.map((pedido: any) => (
                      <div
                        key={pedido.id}
                        className="flex items-start justify-between rounded-lg border p-4"
                      >
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="font-medium">{pedido.descricao}</p>
                            {pedido.urgente && (
                              <Badge variant="destructive" className="text-xs">Urgente</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Qtd: {pedido.quantidade} • {format(new Date(pedido.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                          </p>
                          {pedido.resposta_admin && (
                            <p className="text-sm text-muted-foreground mt-2">
                              <strong>Resposta:</strong> {pedido.resposta_admin}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {pedido.status === 'pendente' && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEditPedido(pedido)}
                                title="Editar pedido"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDeletePedido(pedido.id)}
                                disabled={deletarPedidoMutation.isPending}
                                title="Excluir pedido"
                                className="text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {getStatusBadge(pedido.status)}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Dialog de sucesso com opção WhatsApp */}
        <Dialog open={showSuccessDialog} onOpenChange={setShowSuccessDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-green-600">
                <CheckCircle className="h-6 w-6" />
                Pedido Enviado!
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-lg space-y-2">
                <p className="font-medium">{lastRequest?.descricao}</p>
                <p className="text-sm text-muted-foreground">
                  Quantidade: {lastRequest?.quantidade}
                  {lastRequest?.urgente && <Badge variant="destructive" className="ml-2">Urgente</Badge>}
                </p>
              </div>
              
              <p className="text-sm text-muted-foreground">
                Seu pedido foi registrado no sistema. O administrador será notificado.
              </p>

              <div className="flex flex-col gap-2">
                {whatsappConfig && (
                  <Button 
                    onClick={handleSendWhatsApp}
                    className="bg-green-600 hover:bg-green-700 w-full"
                  >
                    <MessageCircle className="h-4 w-4 mr-2" />
                    Enviar via WhatsApp
                  </Button>
                )}
                <Button 
                  variant="outline" 
                  onClick={() => setShowSuccessDialog(false)}
                  className="w-full"
                >
                  Fechar
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog de edição de pedido */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Editar Pedido</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleSubmitEdit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-descricao">O que você precisa? *</Label>
                <Input
                  id="edit-descricao"
                  value={editForm.descricao}
                  onChange={(e) => setEditForm({ ...editForm, descricao: e.target.value })}
                  placeholder="Ex: Linha branca, agulha, etc."
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-quantidade">Quantidade</Label>
                <Input
                  id="edit-quantidade"
                  type="number"
                  min="1"
                  value={editForm.quantidade}
                  onChange={(e) => setEditForm({ ...editForm, quantidade: e.target.value })}
                />
              </div>
              <div className="flex items-center space-x-2">
                <Switch
                  id="edit-urgente"
                  checked={editForm.urgente}
                  onCheckedChange={(checked) => setEditForm({ ...editForm, urgente: checked })}
                />
                <Label htmlFor="edit-urgente" className="text-sm">É urgente</Label>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-obs">Observações</Label>
                <Textarea
                  id="edit-obs"
                  value={editForm.observacoes}
                  onChange={(e) => setEditForm({ ...editForm, observacoes: e.target.value })}
                  placeholder="Detalhes adicionais..."
                  rows={2}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setIsEditDialogOpen(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={editarPedidoMutation.isPending}>
                  {editarPedidoMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  ) : (
                    <Pencil className="h-4 w-4 mr-2" />
                  )}
                  Salvar
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      </main>
    </div>
  );
}
