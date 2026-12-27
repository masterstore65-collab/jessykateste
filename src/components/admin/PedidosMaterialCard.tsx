import { useState, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { sendWhatsAppMessage } from '@/lib/whatsappApi';
import { registrarAuditoria } from '@/lib/auditoria';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from 'sonner';
import { 
  Package, 
  Loader2, 
  CheckCircle, 
  XCircle, 
  Truck,
  Clock,
  AlertCircle,
  User,
  Search,
  MapPin
} from 'lucide-react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface PedidosMaterialCardProps {
  showOnlyPending?: boolean;
}

export function PedidosMaterialCard({ showOnlyPending = true }: PedidosMaterialCardProps) {
  const queryClient = useQueryClient();
  const [selectedPedido, setSelectedPedido] = useState<any>(null);
  const [resposta, setResposta] = useState('');
  const [qtdEditada, setQtdEditada] = useState('');
  const [loteSelecionado, setLoteSelecionado] = useState('');
  const [alocacoes, setAlocacoes] = useState<Array<{ lote_id: string; qtd_fardos: number }>>([]);
  const [tipoAprovacao, setTipoAprovacao] = useState<'completo' | 'parcial'>('completo');
  const [abaStatus, setAbaStatus] = useState<'todos' | 'pendente' | 'aprovado' | 'em_rota'>('todos');
  const [busca, setBusca] = useState('');
  const [filtroCidade, setFiltroCidade] = useState('todas');
  const [filtroBairro, setFiltroBairro] = useState('todos');
  const [mostrarTodos, setMostrarTodos] = useState(false);

  const { data: lotesAbertos = [] } = useQuery({
    queryKey: ['lotes-abertos-pedidos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('lotes')
        .select('id, numero, descricao')
        .eq('status', 'aberto')
        .order('numero', { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Relatório de pendência do lote anterior da costureira selecionada
  const { data: pendenciasCostureira = [], isLoading: loadingPendencias } = useQuery({
    queryKey: ['pendencias-costureira-pedido', selectedPedido?.solicitante_id],
    queryFn: async () => {
      if (!selectedPedido?.solicitante_id) return [];
      const [pedsRes, prodRes] = await Promise.all([
        supabase
          .from('pedidos_material')
          .select('id, status, lote_id, quantidade')
          .eq('solicitante_id', selectedPedido.solicitante_id)
          .in('status', ['aprovado', 'em_rota', 'entregue'])
          .neq('id', selectedPedido.id),
        supabase
          .from('producao_costura')
          .select('lote_id, quantidade')
          .eq('costureira_id', selectedPedido.solicitante_id),
      ]);

      const pedidoIds = (pedsRes.data || []).map((p: any) => p.id);
      const { data: allocs } = pedidoIds.length
        ? await (supabase as any)
            .from('pedidos_material_lotes')
            .select('lote_id, qtd_fardos, qtd_pecas')
            .in('pedido_id', pedidoIds)
        : { data: [] };

      const recebidoPorLote = new Map<string, { fardos: number; pecas: number }>();
      (allocs || []).forEach((a: any) => {
        const cur = recebidoPorLote.get(a.lote_id) || { fardos: 0, pecas: 0 };
        cur.fardos += Number(a.qtd_fardos || 0);
        cur.pecas += Number(a.qtd_pecas || 0);
        recebidoPorLote.set(a.lote_id, cur);
      });

      // Fallback caso o pedido anterior tenha lote_id direto sem alocação na tabela filha
      (pedsRes.data || []).forEach((p: any) => {
        if (p.lote_id && !recebidoPorLote.has(p.lote_id)) {
          recebidoPorLote.set(p.lote_id, { fardos: 0, pecas: Number(p.quantidade || 0) });
        }
      });

      const costuradoPorLote = new Map<string, number>();
      (prodRes.data || []).forEach((pr: any) => {
        if (pr.lote_id) {
          costuradoPorLote.set(pr.lote_id, (costuradoPorLote.get(pr.lote_id) || 0) + Number(pr.quantidade || 0));
        }
      });

      const loteIds = Array.from(recebidoPorLote.keys());
      if (loteIds.length === 0) return [];

      const { data: lotesInfo } = await supabase
        .from('lotes')
        .select('id, numero, descricao')
        .in('id', loteIds);

      const loteNameMap = new Map((lotesInfo || []).map((l: any) => [l.id, l.descricao || `Lote #${l.numero}`]));

      return loteIds.map((lid) => {
        const rec = recebidoPorLote.get(lid)!;
        const cost = costuradoPorLote.get(lid) || 0;
        const pendente = Math.max(0, rec.pecas - cost);
        return {
          loteId: lid,
          loteNome: loteNameMap.get(lid) || 'Lote',
          recebidoPecas: rec.pecas,
          costuradoPecas: cost,
          pendentePecas: pendente,
        };
      });
    },
    enabled: !!selectedPedido?.solicitante_id,
  });

  const openActionModal = (pedido: any, action: 'aprovado' | 'recusado' | 'editar_qtd') => {
    setSelectedPedido({ ...pedido, action });
    const fardosSolic = pedido.qtd_fardos_aprovados || pedido.qtd_fardos_solicitados || pedido.quantidade || 1;
    setQtdEditada(String(pedido.quantidade ?? ''));
    const defaultLote = pedido.lote_id || lotesAbertos[0]?.id || '';
    setLoteSelecionado(defaultLote);
    setAlocacoes(defaultLote ? [{ lote_id: defaultLote, qtd_fardos: fardosSolic }] : []);
    setTipoAprovacao('completo');
    setResposta('');
  };

  const { data: pedidos, isLoading } = useQuery({
    queryKey: ['pedidos-material-admin', showOnlyPending],
    queryFn: async () => {
      let query = supabase
        .from('pedidos_material')
        .select('*')
        .order('urgente', { ascending: false })
        .order('created_at', { ascending: true });
      
      if (showOnlyPending) {
        query = query.in('status', ['pendente', 'aprovado', 'em_rota']);
      }
      
      const { data, error } = await query;
      if (error) throw error;

      // Buscar nomes e bairros/cidades dos solicitantes
      const solicitanteIds = [...new Set(data.map(p => p.solicitante_id))];
      const [profilesRes, bairrosRes] = await Promise.all([
        solicitanteIds.length
          ? supabase.from('profiles').select('id, nome, bairro_id').in('id', solicitanteIds)
          : Promise.resolve({ data: [] as any[] }),
        supabase.from('bairros').select('id, nome, cidade'),
      ]);

      const bairroMap = new Map((bairrosRes.data || []).map((b: any) => [b.id, b]));
      const profileMap = new Map((profilesRes.data || []).map((p: any) => [p.id, p]));

      return data.map(p => {
        const prof: any = profileMap.get(p.solicitante_id);
        const bairroObj: any = prof?.bairro_id ? bairroMap.get(prof.bairro_id) : null;
        return {
          ...p,
          solicitante_nome: prof?.nome || 'Desconhecido',
          cidade: bairroObj?.cidade || 'Sem cidade',
          bairro: bairroObj?.nome || 'Sem bairro',
        };
      });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
      resposta,
      novaQtd,
    }: {
      id: string;
      status?: string;
      resposta?: string;
      novaQtd?: number;
    }) => {
      const { data: { user } } = await supabase.auth.getUser();
      const pedido = pedidos?.find((p) => p.id === id);

      const updatePayload: any = {};
      if (status) {
        updatePayload.status = status;
        updatePayload.respondido_por = user?.id;
        updatePayload.respondido_em = new Date().toISOString();
      }
      if (resposta !== undefined && resposta.trim() !== '') {
        updatePayload.resposta_admin = resposta.trim();
      }
      if (novaQtd !== undefined && !isNaN(novaQtd) && novaQtd > 0 && pedido && novaQtd !== pedido.quantidade) {
        updatePayload.quantidade = novaQtd;
        updatePayload.resposta_admin =
          (updatePayload.resposta_admin ? updatePayload.resposta_admin + ' | ' : '') +
          `Qtd ajustada de ${pedido.quantidade} para ${novaQtd}`;
      }
      if (status !== 'recusado' && loteSelecionado && selectedPedido?.id === id) {
        updatePayload.lote_id = loteSelecionado;
      }

      // Se houver alocação multi-lote de fardos no modal
      const validAlocs = (status !== 'recusado' && selectedPedido?.id === id ? alocacoes : []).filter((a) => a.lote_id && a.qtd_fardos > 0);
      if (validAlocs.length > 0 && pedido?.qtd_fardos_solicitados) {
        const totalFardosAloc = validAlocs.reduce((s, a) => s + a.qtd_fardos, 0);
        const pecasPorFardo = pedido.qtd_fardos_solicitados > 0
          ? Math.round(pedido.quantidade / pedido.qtd_fardos_solicitados)
          : 240;
        const totalPecasAloc = totalFardosAloc * pecasPorFardo;
        updatePayload.lote_id = validAlocs[0].lote_id;
        updatePayload.qtd_fardos_aprovados = totalFardosAloc;
        updatePayload.quantidade = totalPecasAloc;
        if (tipoAprovacao === 'parcial' || totalFardosAloc < pedido.qtd_fardos_solicitados) {
          updatePayload.resposta_admin =
            (updatePayload.resposta_admin ? updatePayload.resposta_admin + ' | ' : '') +
            `Aprovação Parcial: ${totalFardosAloc} de ${pedido.qtd_fardos_solicitados} fardos (${totalPecasAloc} pçs)`;
        }
      }

      const { error } = await supabase
        .from('pedidos_material')
        .update(updatePayload)
        .eq('id', id);
      if (error) throw error;

      // Se cancelado/recusado, remove alocações de lotes vinculadas ao pedido
      if (status === 'recusado') {
        await (supabase as any).from('pedidos_material_lotes').delete().eq('pedido_id', id);
      }

      // Salvar alocações por lote em pedidos_material_lotes
      if (validAlocs.length > 0 && status !== 'recusado') {
        await (supabase as any).from('pedidos_material_lotes').delete().eq('pedido_id', id);
        const pecasPorFardo = pedido?.qtd_fardos_solicitados && pedido.qtd_fardos_solicitados > 0
          ? Math.round(pedido.quantidade / pedido.qtd_fardos_solicitados)
          : 1;
        await (supabase as any).from('pedidos_material_lotes').insert(
          validAlocs.map((a) => ({
            pedido_id: id,
            lote_id: a.lote_id,
            qtd_fardos: a.qtd_fardos,
            qtd_pecas: a.qtd_fardos * pecasPorFardo,
          }))
        );
      }

      if (novaQtd !== undefined && pedido && novaQtd !== pedido.quantidade) {
        await registrarAuditoria({
          tabela: 'pedidos_material',
          registroId: id,
          campo: 'quantidade',
          valorAnterior: String(pedido.quantidade),
          valorNovo: String(novaQtd),
          alteradoPor: user?.id,
        });
      }

      // Notificação automática via WhatsApp Baileys
      if (pedido?.solicitante_id && status) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('nome, telefone')
          .eq('id', pedido.solicitante_id)
          .single();
        if (prof?.telefone) {
          const firstName = (prof.nome || '').split(' ')[0] || 'Colega';
          const qtdFinal = updatePayload.quantidade ?? (novaQtd && novaQtd > 0 ? novaQtd : pedido.quantidade);
          const statusMsg =
            status === 'aprovado'
              ? 'APROVADO (Aguardando Despacho) ✅'
              : status === 'em_rota'
              ? 'SAIU PARA ENTREGA COM O MOTORISTA 🚚'
              : status === 'entregue'
              ? 'ENTREGUE NO LOCAL 📦'
              : status === 'recusado'
              ? 'CANCELADO / RECUSADO ❌'
              : status.toUpperCase();
          const obsLinha = updatePayload.resposta_admin
            ? status === 'recusado'
              ? `\n❌ *Motivo:* ${updatePayload.resposta_admin}`
              : `\n📝 Obs: ${updatePayload.resposta_admin}`
            : '';
          await sendWhatsAppMessage(
            prof.telefone,
            `📦 *Atualização de Pedido de Material*\n\n` +
              `Olá, *${firstName}*! Seu pedido (*${pedido.descricao}* — Qtd: *${qtdFinal}*) foi atualizado para:\n*${statusMsg}*` +
              obsLinha
          );
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pedidos-material-admin'] });
      queryClient.invalidateQueries({ queryKey: ['motorista-pedidos-despacho'] });
      toast.success('Pedido atualizado!');
      setSelectedPedido(null);
      setResposta('');
      setQtdEditada('');
    },
    onError: () => toast.error('Erro ao atualizar pedido'),
  });

  const handleAction = (pedidoId: string, action: string) => {
    const parsedQtd = qtdEditada ? parseInt(qtdEditada, 10) : undefined;
    if (action === 'recusado' && !resposta.trim()) {
      toast.error('Informe o motivo do cancelamento');
      return;
    }
    if (action === 'editar_qtd') {
      if (!parsedQtd || parsedQtd <= 0) {
        toast.error('Informe uma quantidade válida maior que zero');
        return;
      }
      updateStatusMutation.mutate({ id: pedidoId, novaQtd: parsedQtd, resposta });
      return;
    }
    updateStatusMutation.mutate({ id: pedidoId, status: action, resposta, novaQtd: parsedQtd });
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pendente':
        return <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200"><Clock className="h-3 w-3 mr-1" />Pendente</Badge>;
      case 'aprovado':
        return <Badge variant="outline" className="bg-amber-50 text-amber-800 border-amber-300"><Truck className="h-3 w-3 mr-1" />Aguardando Despacho</Badge>;
      case 'em_rota':
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-300"><Truck className="h-3 w-3 mr-1" />Saiu para Entrega</Badge>;
      case 'recusado':
        return <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200"><AlertCircle className="h-3 w-3 mr-1" />Recusado</Badge>;
      case 'entregue':
        return <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200"><Package className="h-3 w-3 mr-1" />Entregue</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const pendingCount = pedidos?.filter(p => p.status === 'pendente').length || 0;
  const dispatchCount = pedidos?.filter(p => p.status === 'aprovado').length || 0;
  const inRouteCount = pedidos?.filter(p => p.status === 'em_rota').length || 0;

  const cidadesDisponiveis = useMemo(() => {
    const set = new Set((pedidos || []).map((p: any) => p.cidade).filter(Boolean));
    return Array.from(set).sort();
  }, [pedidos]);

  const bairrosDisponiveis = useMemo(() => {
    const set = new Set(
      (pedidos || [])
        .filter((p: any) => filtroCidade === 'todas' || p.cidade === filtroCidade)
        .map((p: any) => p.bairro)
        .filter(Boolean)
    );
    return Array.from(set).sort();
  }, [pedidos, filtroCidade]);

  const pedidosFiltrados = useMemo(() => {
    const term = busca.trim().toLowerCase();
    return (pedidos || []).filter((p: any) => {
      if (abaStatus !== 'todos' && p.status !== abaStatus) return false;
      if (filtroCidade !== 'todas' && p.cidade !== filtroCidade) return false;
      if (filtroBairro !== 'todos' && p.bairro !== filtroBairro) return false;
      if (
        term &&
        !String(p.solicitante_nome || '').toLowerCase().includes(term) &&
        !String(p.descricao || '').toLowerCase().includes(term) &&
        !String(p.bairro || '').toLowerCase().includes(term) &&
        !String(p.cidade || '').toLowerCase().includes(term)
      ) {
        return false;
      }
      return true;
    });
  }, [pedidos, abaStatus, filtroCidade, filtroBairro, busca]);

  const LIMITE_INICIAL = 8;
  const pedidosVisiveis = mostrarTodos
    ? pedidosFiltrados
    : pedidosFiltrados.slice(0, LIMITE_INICIAL);

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  if (!pedidos || pedidos.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-5 w-5" />
            Pedidos de Material
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-center py-4">
            Nenhum pedido pendente
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base flex-wrap">
            <Package className="h-5 w-5" />
            Pedidos de Material
            {pendingCount > 0 && (
              <Badge variant="destructive" className="ml-1">
                {pendingCount} pendente{pendingCount > 1 ? 's' : ''}
              </Badge>
            )}
            {dispatchCount > 0 && (
              <Badge className="bg-amber-600 hover:bg-amber-600 text-white ml-1">
                {dispatchCount} aguardando despacho
              </Badge>
            )}
            {inRouteCount > 0 && (
              <Badge className="bg-blue-600 hover:bg-blue-600 text-white ml-1">
                {inRouteCount} em rota
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Abas de etapa + filtros para escalar com muitas costureiras */}
          <div className="flex flex-wrap gap-1.5 pb-1">
            {[
              { id: 'todos', label: `Todos (${pedidos.length})` },
              { id: 'pendente', label: `Pendentes (${pendingCount})` },
              { id: 'aprovado', label: `Aguard. Despacho (${dispatchCount})` },
              { id: 'em_rota', label: `Em Rota (${inRouteCount})` },
            ].map((tab) => (
              <Button
                key={tab.id}
                type="button"
                size="sm"
                variant={abaStatus === tab.id ? 'default' : 'outline'}
                className="h-7 text-xs"
                onClick={() => {
                  setAbaStatus(tab.id as any);
                  setMostrarTodos(false);
                }}
              >
                {tab.label}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar costureira ou material..."
                className="pl-8 h-8 text-xs"
              />
            </div>
            <Select
              value={filtroCidade}
              onValueChange={(v) => {
                setFiltroCidade(v);
                setFiltroBairro('todos');
              }}
            >
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Todas as cidades" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todas">Todas as cidades</SelectItem>
                {cidadesDisponiveis.map((c) => (
                  <SelectItem key={c} value={c}>{c}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filtroBairro} onValueChange={setFiltroBairro}>
              <SelectTrigger className="h-8 text-xs">
                <SelectValue placeholder="Todos os bairros" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os bairros</SelectItem>
                {bairrosDisponiveis.map((b) => (
                  <SelectItem key={b} value={b}>{b}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {pedidosFiltrados.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Nenhum pedido encontrado com esses filtros.
            </p>
          ) : (
            pedidosVisiveis.map((pedido: any) => (
            <div
              key={pedido.id}
              className={`rounded-lg border p-4 ${pedido.urgente ? 'border-red-200 bg-red-50/30' : ''}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium">{pedido.descricao}</p>
                    {pedido.urgente && (
                      <Badge variant="destructive" className="text-xs">Urgente</Badge>
                    )}
                    {getStatusBadge(pedido.status)}
                  </div>
                  <p className="text-sm text-muted-foreground flex items-center gap-1.5 flex-wrap">
                    <span className="inline-flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {pedido.solicitante_nome}
                    </span>
                    <span>• Qtd: {pedido.quantidade}</span>
                    <span className="inline-flex items-center gap-1 text-xs">
                      <MapPin className="h-3 w-3" />
                      {pedido.cidade} — {pedido.bairro}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {format(new Date(pedido.created_at), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR })}
                  </p>
                  {pedido.observacoes && (
                    <p className="text-sm text-muted-foreground mt-1">
                      <strong>Obs:</strong> {pedido.observacoes}
                    </p>
                  )}
                </div>
                {pedido.status === 'aprovado' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => openActionModal(pedido, 'editar_qtd')}
                    >
                      Editar
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => openActionModal(pedido, 'recusado')}
                    >
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      className="bg-amber-600 hover:bg-amber-700 text-white gap-1.5"
                      onClick={() => updateStatusMutation.mutate({ id: pedido.id, status: 'em_rota' })}
                      disabled={updateStatusMutation.isPending}
                    >
                      <Truck className="h-4 w-4" />
                      Saiu para Entrega
                    </Button>
                  </div>
                )}
                {pedido.status === 'em_rota' && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => openActionModal(pedido, 'recusado')}
                    >
                      Cancelar
                    </Button>
                    <Button
                      size="sm"
                      className="bg-blue-600 hover:bg-blue-700 text-white gap-1.5"
                      onClick={() => updateStatusMutation.mutate({ id: pedido.id, status: 'entregue' })}
                      disabled={updateStatusMutation.isPending}
                    >
                      <CheckCircle className="h-4 w-4" />
                      Confirmar Entrega
                    </Button>
                  </div>
                )}
                {pedido.status === 'pendente' && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-green-600 border-green-200 hover:bg-green-50"
                      onClick={() => openActionModal(pedido, 'aprovado')}
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => openActionModal(pedido, 'recusado')}
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                )}
              </div>
            </div>
          ))
          )}
          {pedidosFiltrados.length > LIMITE_INICIAL && (
            <div className="pt-1 text-center">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setMostrarTodos(!mostrarTodos)}
              >
                {mostrarTodos
                  ? 'Mostrar menos'
                  : `Ver todos os ${pedidosFiltrados.length} pedidos`}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedPedido} onOpenChange={() => setSelectedPedido(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedPedido?.action === 'aprovado'
                ? 'Aprovar Pedido'
                : selectedPedido?.action === 'editar_qtd'
                ? 'Editar Quantidade para Envio'
                : 'Recusar Pedido'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="font-medium">{selectedPedido?.descricao}</p>
              <p className="text-sm text-muted-foreground">
                Solicitado por: {selectedPedido?.solicitante_nome} • Qtd solicitada: {selectedPedido?.quantidade}
              </p>
            </div>
            {(selectedPedido?.action === 'aprovado' || selectedPedido?.action === 'editar_qtd') && (
              <>
                {/* Relatório de Pendências de Lotes Anteriores da Costureira */}
                <div className="rounded-lg border p-3 text-xs space-y-1.5 bg-background">
                  <p className="font-semibold text-foreground">Histórico de Entregas da Costureira:</p>
                  {loadingPendencias ? (
                    <p className="text-muted-foreground">Verificando lotes anteriores...</p>
                  ) : pendenciasCostureira.length === 0 ? (
                    <p className="text-emerald-700 font-medium">✅ Sem lotes anteriores pendentes.</p>
                  ) : (
                    <div className="space-y-1">
                      {pendenciasCostureira.map((pend: any) => (
                        <div
                          key={pend.loteId}
                          className={`flex items-center justify-between px-2 py-1 rounded ${
                            pend.pendentePecas > 0 ? 'bg-amber-50 text-amber-900 border border-amber-200' : 'bg-emerald-50 text-emerald-800'
                          }`}
                        >
                          <span className="font-medium">{pend.loteNome}</span>
                          <span>
                            Recebido: {pend.recebidoPecas} • Costurado: {pend.costuradoPecas} •{' '}
                            <strong>{pend.pendentePecas > 0 ? `Falta: ${pend.pendentePecas} pçs` : 'Concluído ✓'}</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {selectedPedido?.qtd_fardos_solicitados ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-medium">Tipo de Aprovação</Label>
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant={tipoAprovacao === 'completo' ? 'default' : 'outline'}
                          onClick={() => setTipoAprovacao('completo')}
                        >
                          Completa
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={tipoAprovacao === 'parcial' ? 'default' : 'outline'}
                          onClick={() => setTipoAprovacao('parcial')}
                        >
                          Parcial
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm font-medium">Fardos por Lote / Bobina</Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setAlocacoes([...alocacoes, { lote_id: lotesAbertos[0]?.id || '', qtd_fardos: 1 }])
                          }
                        >
                          + Adicionar Lote
                        </Button>
                      </div>
                      {alocacoes.map((aloc, idx) => (
                        <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                          <div className="col-span-8">
                            <Select
                              value={aloc.lote_id}
                              onValueChange={(v) => {
                                const next = [...alocacoes];
                                next[idx].lote_id = v;
                                setAlocacoes(next);
                              }}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Selecione a bobina" />
                              </SelectTrigger>
                              <SelectContent>
                                {lotesAbertos.map((l) => (
                                  <SelectItem key={l.id} value={l.id}>
                                    {l.descricao || `Lote #${l.numero}`}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              min="1"
                              value={aloc.qtd_fardos}
                              onChange={(e) => {
                                const next = [...alocacoes];
                                next[idx].qtd_fardos = parseInt(e.target.value) || 0;
                                setAlocacoes(next);
                              }}
                              placeholder="Fardos"
                            />
                          </div>
                          <div className="col-span-1 text-right">
                            {alocacoes.length > 1 && (
                              <Button
                                type="button"
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive"
                                onClick={() => setAlocacoes(alocacoes.filter((_, i) => i !== idx))}
                              >
                                ×
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Lote / Bobina que será enviado</Label>
                      <Select value={loteSelecionado} onValueChange={setLoteSelecionado}>
                        <SelectTrigger>
                          <SelectValue placeholder="Selecione a bobina / lote" />
                        </SelectTrigger>
                        <SelectContent>
                          {lotesAbertos.map((l) => (
                            <SelectItem key={l.id} value={l.id}>
                              {l.descricao || `Lote #${l.numero}`}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Quantidade que será enviada</Label>
                      <Input
                        type="number"
                        min="1"
                        value={qtdEditada}
                        onChange={(e) => setQtdEditada(e.target.value)}
                      />
                    </div>
                  </>
                )}
              </>
            )}
            <div className="space-y-2">
              <label className="text-sm font-medium">
                {selectedPedido?.action === 'recusado'
                  ? 'Motivo do Cancelamento *'
                  : 'Resposta (opcional)'}
              </label>
              <Textarea
                value={resposta}
                onChange={(e) => setResposta(e.target.value)}
                placeholder={selectedPedido?.action === 'aprovado' 
                  ? 'Ex: Será entregue amanhã...' 
                  : selectedPedido?.action === 'recusado'
                  ? 'Informe o motivo do cancelamento para enviar ao solicitante...'
                  : 'Ex: Material indisponível no momento...'}
                rows={3}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSelectedPedido(null)}>
                Cancelar
              </Button>
              <Button
                onClick={() => handleAction(selectedPedido.id, selectedPedido.action)}
                disabled={updateStatusMutation.isPending}
                className={
                  selectedPedido?.action === 'aprovado'
                    ? 'bg-green-600 hover:bg-green-700'
                    : selectedPedido?.action === 'editar_qtd'
                    ? 'bg-blue-600 hover:bg-blue-700'
                    : 'bg-red-600 hover:bg-red-700'
                }
              >
                {updateStatusMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : selectedPedido?.action === 'recusado' ? (
                  <XCircle className="h-4 w-4 mr-2" />
                ) : (
                  <CheckCircle className="h-4 w-4 mr-2" />
                )}
                {selectedPedido?.action === 'aprovado'
                  ? 'Aprovar'
                  : selectedPedido?.action === 'editar_qtd'
                  ? 'Salvar Alteração'
                  : 'Cancelar / Recusar'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
