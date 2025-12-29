import { useState, useEffect } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { toast } from 'sonner';
import { Settings, Save, Loader2, MessageCircle } from 'lucide-react';

export function ConfiguracoesCard() {
  const queryClient = useQueryClient();
  const [whatsappNumber, setWhatsappNumber] = useState('');

  const { data: configs, isLoading } = useQuery({
    queryKey: ['configuracoes'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('configuracoes')
        .select('*');
      if (error) throw error;
      return data;
    },
  });

  useEffect(() => {
    if (configs) {
      const whatsappConfig = configs.find((c: any) => c.chave === 'whatsapp_admin');
      if (whatsappConfig) {
        setWhatsappNumber(whatsappConfig.valor || '');
      }
    }
  }, [configs]);

  const updateConfigMutation = useMutation({
    mutationFn: async ({ chave, valor }: { chave: string; valor: string }) => {
      const { data: { user } } = await supabase.auth.getUser();
      
      const { error } = await supabase
        .from('configuracoes')
        .update({ valor, updated_by: user?.id } as any)
        .eq('chave', chave);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['configuracoes'] });
      toast.success('Configuração salva!');
    },
    onError: () => toast.error('Erro ao salvar configuração'),
  });

  const handleSaveWhatsApp = () => {
    // Limpar número (remover caracteres não numéricos)
    const cleanNumber = whatsappNumber.replace(/\D/g, '');
    updateConfigMutation.mutate({ chave: 'whatsapp_admin', valor: cleanNumber });
  };

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex justify-center py-8">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Settings className="h-5 w-5" />
          Configurações
        </CardTitle>
        <CardDescription>
          Configure notificações e integrações
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="whatsapp" className="flex items-center gap-2">
            <MessageCircle className="h-4 w-4 text-green-600" />
            WhatsApp para Notificações
          </Label>
          <div className="flex gap-2">
            <Input
              id="whatsapp"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="5516999999999 (com DDD)"
              className="flex-1"
            />
            <Button 
              onClick={handleSaveWhatsApp}
              disabled={updateConfigMutation.isPending}
            >
              {updateConfigMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Número que receberá os pedidos de material via WhatsApp (formato: 5516999999999)
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
