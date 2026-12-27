import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Loader2, MessageSquare, RefreshCw, LogOut, CheckCircle2, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import {
  getWhatsAppStatus,
  reconnectWhatsApp,
  logoutWhatsApp,
} from '@/lib/whatsappApi';

export function WhatsAppBaileysCard() {
  const queryClient = useQueryClient();

  const { data: status, isLoading, isError } = useQuery({
    queryKey: ['whatsapp-baileys-status'],
    queryFn: getWhatsAppStatus,
    refetchInterval: (query) => (query.state.data?.state === 'connected' ? 15000 : 4000),
    retry: 1,
  });

  const reconnectMutation = useMutation({
    mutationFn: reconnectWhatsApp,
    onSuccess: () => {
      toast.success('Reconectando WhatsApp...');
      queryClient.invalidateQueries({ queryKey: ['whatsapp-baileys-status'] });
    },
    onError: () => toast.error('Erro ao reconectar'),
  });

  const logoutMutation = useMutation({
    mutationFn: logoutWhatsApp,
    onSuccess: () => {
      toast.success('WhatsApp desconectado. Novo QR Code será gerado.');
      queryClient.invalidateQueries({ queryKey: ['whatsapp-baileys-status'] });
    },
    onError: () => toast.error('Erro ao desconectar'),
  });

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-5 w-5 text-emerald-600" />
              WhatsApp Automático (Baileys)
            </CardTitle>
            <CardDescription>
              Envio automático de avisos PIX/material e lançamento de produção pelas costureiras no WhatsApp
            </CardDescription>
          </div>
          {status?.state === 'connected' ? (
            <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Conectado ({status.phone})
            </Badge>
          ) : status?.state === 'qr' ? (
            <Badge variant="outline" className="border-amber-500 text-amber-700 gap-1">
              <QrCode className="h-3.5 w-3.5" />
              Aguardando leitura do QR Code
            </Badge>
          ) : (
            <Badge variant="secondary">
              {isError ? 'Serviço offline' : 'Conectando...'}
            </Badge>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {isLoading ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
            <Loader2 className="h-4 w-4 animate-spin" />
            Verificando conexão com Baileys...
          </div>
        ) : isError ? (
          <p className="text-sm text-muted-foreground">
            Serviço Baileys indisponível no momento. Clique em Reconectar para tentar novamente.
          </p>
        ) : (
          <>
            {status?.state === 'qr' && status.qrDataUrl && (
              <div className="flex flex-col sm:flex-row items-center gap-4 p-4 rounded-lg border bg-muted/30">
                <img
                  src={status.qrDataUrl}
                  alt="QR Code WhatsApp Baileys"
                  className="w-48 h-48 rounded-md border bg-white p-2"
                />
                <div className="space-y-2 text-sm">
                  <p className="font-semibold">Escaneie com o WhatsApp da fábrica:</p>
                  <ol className="list-decimal list-inside text-muted-foreground space-y-1 text-xs">
                    <li>Abra o WhatsApp no celular da oficina</li>
                    <li>Toque em <strong>Aparelhos conectados</strong> &rarr; <strong>Conectar aparelho</strong></li>
                    <li>Aponte a câmera para este QR Code</li>
                  </ol>
                </div>
              </div>
            )}

            {status?.state === 'connected' && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900 space-y-1">
                <p>
                  <strong>Bot ativo!</strong> As costureiras cadastradas com telefone podem enviar{' '}
                  <strong>"menu"</strong> ou <strong>"oi"</strong> para lançar produção ou consultar ganhos.
                </p>
                <p>
                  Avisos de <strong>Pagamento PIX Pago</strong> e <strong>Pedido de Material</strong> também são enviados automaticamente.
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-xs text-muted-foreground">
              <div className="space-x-3">
                <span>Baileys: <strong>v{status?.baileysVersion || '-'}</strong></span>
                {status?.waVersion && <span>WA Web: <strong>v{status.waVersion}</strong></span>}
                <span className="text-emerald-700 font-medium">• Verificação e atualização automática ativas</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reconnectMutation.mutate()}
                  disabled={reconnectMutation.isPending}
                  className="gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reconectar
                </Button>
                {status?.state === 'connected' && (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => logoutMutation.mutate()}
                    disabled={logoutMutation.isPending}
                    className="gap-1.5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Desconectar
                  </Button>
                )}
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
