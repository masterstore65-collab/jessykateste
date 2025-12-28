import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Loader2, BarChart3, Scissors, Package, AlertTriangle, Truck } from 'lucide-react';

export default function Relatorios() {
  const { user, role, loading: authLoading } = useAuth();

  const { data: stats, isLoading } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: async () => {
      const [costuraRes, dobraRes, perdasRes, materialRes] = await Promise.all([
        supabase.from('producao_costura').select('quantidade', { count: 'exact' }),
        supabase.from('producao_dobra').select('quantidade', { count: 'exact' }),
        supabase.from('perdas').select('quantidade', { count: 'exact' }),
        supabase.from('controle_material').select('quantidade_entregue, quantidade_recolhida'),
      ]);
      
      const totalCostura = costuraRes.data?.reduce((sum, r) => sum + r.quantidade, 0) || 0;
      const totalDobra = dobraRes.data?.reduce((sum, r) => sum + r.quantidade, 0) || 0;
      const totalPerdas = perdasRes.data?.reduce((sum, r) => sum + r.quantidade, 0) || 0;
      const totalEntregue = materialRes.data?.reduce((sum, r) => sum + r.quantidade_entregue, 0) || 0;
      const totalRecolhido = materialRes.data?.reduce((sum, r) => sum + r.quantidade_recolhida, 0) || 0;
      
      return {
        totalCostura,
        totalDobra,
        totalPerdas,
        totalEntregue,
        totalRecolhido,
        saldoMaterial: totalEntregue - totalRecolhido,
      };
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
      <PageHeader title="Relatórios" subtitle="Visualizar dados" />
      
      <main className="container py-6 space-y-6">
        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Scissors className="h-4 w-4 text-primary" />
                    Total Costurado
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{stats?.totalCostura.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Package className="h-4 w-4 text-primary" />
                    Total Dobrado
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{stats?.totalDobra.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    Total Perdas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold text-destructive">{stats?.totalPerdas.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Truck className="h-4 w-4 text-warning" />
                    Material Entregue
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{stats?.totalEntregue.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Truck className="h-4 w-4 text-success" />
                    Material Recolhido
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{stats?.totalRecolhido.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BarChart3 className="h-4 w-4 text-primary" />
                    Saldo em Campo
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-3xl font-bold">{stats?.saldoMaterial.toLocaleString()}</p>
                  <p className="text-sm text-muted-foreground">unidades</p>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Relatórios Detalhados</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-muted-foreground">
                  Funcionalidade de exportação em PDF e Excel em desenvolvimento.
                </p>
              </CardContent>
            </Card>
          </>
        )}
      </main>
    </div>
  );
}
