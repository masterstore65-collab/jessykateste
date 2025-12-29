import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Textarea } from '@/components/ui/textarea';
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
  User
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

  const { data: pedidos, isLoading } = useQuery({
    queryKey: ['pedidos-material-admin', showOnlyPending],
    queryFn: async () => {
      let query = supabase
        .from('pedidos_material')
        .select('*')
        .order('urgente', { ascending: false })
        .order('created_at', { ascending: true });
      
      if (showOnlyPending) {
        query = query.eq('status', 'pendente');
      }
      
      const { data, error } = await query;
      if (error) throw error;

      // Buscar nomes dos solicitantes
      const solicitanteIds = [...new Set(data.map(p => p.solicitante_id))];
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, nome')
        .in('id', solicitanteIds);

      const profileMap = new Map(profiles?.map(p => [p.id, p.nome]) || []);

      return data.map(p => ({
        ...p,
        solicitante_nome: profileMap.get(p.solicitante_id) || 'Desconhecido'
      }));
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status, resposta }: { id: string; status: string; resposta?: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from('pedidos_material')
        .update({
          status,
          resposta_admin: resposta || null,
          respondido_por: user?.id,
          respondido_em: new Date().toISOString(),
        } as any)
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pedidos-material-admin'] });
      toast.success('Pedido atualizado!');
      setSelectedPedido(null);
      setResposta('');
    },
    onError: () => toast.error('Erro ao atualizar pedido'),
  });

  const handleAction = (pedidoId: string, status: string) => {
    updateStatusMutation.mutate({ id: pedidoId, status, resposta });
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

  const pendingCount = pedidos?.filter(p => p.status === 'pendente').length || 0;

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
          <CardTitle className="flex items-center gap-2 text-base">
            <Package className="h-5 w-5" />
            Pedidos de Material
            {pendingCount > 0 && (
              <Badge variant="destructive" className="ml-2">
                {pendingCount} pendente{pendingCount > 1 ? 's' : ''}
              </Badge>
            )}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {pedidos.map((pedido: any) => (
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
                  <p className="text-sm text-muted-foreground flex items-center gap-1">
                    <User className="h-3 w-3" />
                    {pedido.solicitante_nome} • Qtd: {pedido.quantidade}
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
                {pedido.status === 'pendente' && (
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-green-600 border-green-200 hover:bg-green-50"
                      onClick={() => setSelectedPedido({ ...pedido, action: 'aprovado' })}
                    >
                      <CheckCircle className="h-4 w-4" />
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-red-600 border-red-200 hover:bg-red-50"
                      onClick={() => setSelectedPedido({ ...pedido, action: 'recusado' })}
                    >
                      <XCircle className="h-4 w-4" />
                    </Button>
                  </div>
                )}
                {pedido.status === 'aprovado' && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-blue-600 border-blue-200 hover:bg-blue-50"
                    onClick={() => handleAction(pedido.id, 'entregue')}
                    disabled={updateStatusMutation.isPending}
                  >
                    <Truck className="h-4 w-4 mr-1" />
                    Entregue
                  </Button>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Dialog open={!!selectedPedido} onOpenChange={() => setSelectedPedido(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {selectedPedido?.action === 'aprovado' ? 'Aprovar Pedido' : 'Recusar Pedido'}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-3 bg-muted rounded-lg">
              <p className="font-medium">{selectedPedido?.descricao}</p>
              <p className="text-sm text-muted-foreground">
                Solicitado por: {selectedPedido?.solicitante_nome} • Qtd: {selectedPedido?.quantidade}
              </p>
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Resposta (opcional)</label>
              <Textarea
                value={resposta}
                onChange={(e) => setResposta(e.target.value)}
                placeholder={selectedPedido?.action === 'aprovado' 
                  ? 'Ex: Será entregue amanhã...' 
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
                className={selectedPedido?.action === 'aprovado' 
                  ? 'bg-green-600 hover:bg-green-700' 
                  : 'bg-red-600 hover:bg-red-700'}
              >
                {updateStatusMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : selectedPedido?.action === 'aprovado' ? (
                  <CheckCircle className="h-4 w-4 mr-2" />
                ) : (
                  <XCircle className="h-4 w-4 mr-2" />
                )}
                {selectedPedido?.action === 'aprovado' ? 'Aprovar' : 'Recusar'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
