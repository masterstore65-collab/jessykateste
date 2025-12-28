import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Loader2, DollarSign } from 'lucide-react';
import { format } from 'date-fns';

export default function Pagamentos() {
  const { user, role, loading: authLoading } = useAuth();

  const { data: pagamentos, isLoading } = useQuery({
    queryKey: ['pagamentos'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('pagamentos')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      return data;
    },
  });

  const { data: funcionarios } = useQuery({
    queryKey: ['funcionarios-map'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, nome');
      if (error) throw error;
      return new Map(data.map(f => [f.id, f.nome]));
    },
  });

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
      <PageHeader title="Pagamentos" subtitle="Apuração e controle" />
      
      <main className="container py-6 space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-5 w-5" />
              Histórico de Pagamentos
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="flex justify-center py-4">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
              </div>
            ) : pagamentos?.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                Nenhum pagamento registrado ainda.
              </p>
            ) : (
              <div className="space-y-3">
                {pagamentos?.map((pag) => (
                  <div
                    key={pag.id}
                    className="flex items-center justify-between rounded-lg border p-4"
                  >
                    <div>
                      <p className="font-medium">
                        {funcionarios?.get(pag.funcionario_id) || 'Funcionário'}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {format(new Date(pag.periodo_inicio), 'dd/MM')} - {format(new Date(pag.periodo_fim), 'dd/MM/yyyy')}
                      </p>
                      <p className="text-xs text-muted-foreground mt-1">
                        {pag.quantidade_total} unidades • {pag.etapa === 'costura' ? 'Costura' : 'Dobra'}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-success">
                        R$ {pag.valor_total.toFixed(2)}
                      </p>
                      <Badge variant={pag.status === 'pago' ? 'default' : 'secondary'}>
                        {pag.status === 'pago' ? 'Pago' : 'Pendente'}
                      </Badge>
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
