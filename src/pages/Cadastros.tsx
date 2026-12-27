import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeader } from '@/components/PageHeader';
import { Loader2 } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ModelosTab } from '@/components/cadastros/ModelosTab';
import { BobinasTab } from '@/components/cadastros/BobinasTab';
import { BairrosTab } from '@/components/cadastros/BairrosTab';
import { UsuariosTab } from '@/components/cadastros/UsuariosTab';

export default function Cadastros() {
  const { user, role, loading: authLoading } = useAuth();

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (role !== 'admin') return <Navigate to="/" replace />;

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Cadastros" subtitle="Modelos, bobinas, bairros, usuários" />
      <main className="container py-6">
        <Tabs defaultValue="modelos" className="w-full">
          <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 h-auto">
            <TabsTrigger value="modelos">Modelos</TabsTrigger>
            <TabsTrigger value="bobinas">Bobinas</TabsTrigger>
            <TabsTrigger value="bairros">Bairros</TabsTrigger>
            <TabsTrigger value="usuarios">Usuários</TabsTrigger>
          </TabsList>
          <TabsContent value="modelos">
            <ModelosTab />
          </TabsContent>
          <TabsContent value="bobinas">
            <BobinasTab />
          </TabsContent>
          <TabsContent value="bairros">
            <BairrosTab />
          </TabsContent>
          <TabsContent value="usuarios">
            <UsuariosTab />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
