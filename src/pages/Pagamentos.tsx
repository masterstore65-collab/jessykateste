import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { Loader2 } from 'lucide-react';
import { ApuracaoCard } from '@/components/pagamentos/ApuracaoCard';
import { ValesCard } from '@/components/pagamentos/ValesCard';
import { HistoricoPagamentos } from '@/components/pagamentos/HistoricoPagamentos';

export default function Pagamentos() {
  const { user, role, loading: authLoading } = useAuth();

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
        <ApuracaoCard userId={user.id} />
        <ValesCard userId={user.id} />
        <HistoricoPagamentos />
      </main>
    </div>
  );
}
