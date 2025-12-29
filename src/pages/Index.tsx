import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { 
  Scissors, 
  Package, 
  Users, 
  Truck, 
  AlertTriangle, 
  DollarSign, 
  BarChart3,
  LogOut,
  Loader2,
  Settings,
  PackageOpen
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PedidosMaterialCard } from '@/components/admin/PedidosMaterialCard';
import { ConfiguracoesCard } from '@/components/admin/ConfiguracoesCard';

export default function Index() {
  const { user, role, profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  const getRoleLabel = (role: string | null) => {
    const labels: Record<string, string> = {
      admin: 'Administrador',
      encarregada: 'Encarregada',
      costureira: 'Costureira',
      funcionaria_dobra: 'Funcionária de Dobra',
      motorista: 'Motorista'
    };
    return role ? labels[role] || role : 'Sem função definida';
  };

  const menuItems = [
    { 
      icon: PackageOpen, 
      title: 'Pedidos de Material', 
      desc: 'Solicitar materiais que precisa', 
      href: '/painel-costureira?tab=material',
      roles: ['costureira']
    },
    { 
      icon: Scissors, 
      title: 'Minha Produção', 
      desc: 'Registrar e acompanhar ganhos', 
      href: '/painel-costureira',
      roles: ['costureira']
    },
    {
      icon: Scissors, 
      title: 'Produção Costura', 
      desc: 'Registrar produção da equipe', 
      href: '/producao/costura',
      roles: ['encarregada']
    },
    { 
      icon: Package, 
      title: 'Produção Dobra', 
      desc: 'Registrar dobra e embalagem', 
      href: '/producao/dobra',
      roles: ['encarregada', 'funcionaria_dobra']
    },
    { 
      icon: Truck, 
      title: 'Controle Material', 
      desc: 'Entrega e recolhimento', 
      href: '/material',
      roles: ['encarregada']
    },
    { 
      icon: AlertTriangle, 
      title: 'Perdas', 
      desc: 'Registrar material perdido', 
      href: '/perdas',
      roles: ['encarregada']
    },
    { 
      icon: DollarSign, 
      title: 'Pagamentos', 
      desc: 'Apuração e controle', 
      href: '/pagamentos',
      roles: ['admin', 'encarregada']
    },
    { 
      icon: BarChart3, 
      title: 'Relatórios', 
      desc: 'Visualizar dados', 
      href: '/relatorios',
      roles: ['admin', 'encarregada']
    },
    { 
      icon: Users, 
      title: 'Equipes', 
      desc: 'Gerenciar funcionários', 
      href: '/equipes',
      roles: ['admin', 'encarregada']
    },
    { 
      icon: Settings, 
      title: 'Cadastros', 
      desc: 'Modelos, bairros, usuários', 
      href: '/cadastros',
      roles: ['admin']
    },
    { 
      icon: Truck, 
      title: 'Coleta de Material', 
      desc: 'Registrar retiradas', 
      href: '/coleta',
      roles: ['motorista']
    },
  ];

  const visibleItems = menuItems.filter(item => 
    !role || item.roles.includes(role)
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b bg-card">
        <div className="container flex h-16 items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
              <Scissors className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Gestão Produção</h1>
              <p className="text-xs text-muted-foreground">{getRoleLabel(role)}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:block">
              {profile?.nome || user.email}
            </span>
            <Button variant="ghost" size="icon" onClick={signOut}>
              <LogOut className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="container py-6">
        {!role && (
          <Card className="mb-6 border-warning bg-warning/10">
            <CardContent className="flex items-center gap-3 py-4">
              <AlertTriangle className="h-5 w-5 text-warning" />
              <div>
                <p className="font-medium">Acesso pendente</p>
                <p className="text-sm text-muted-foreground">
                  Aguarde o administrador liberar sua função no sistema.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleItems.map((item) => (
            <Link key={item.href} to={item.href}>
              <Card className="h-full transition-all hover:border-primary hover:shadow-md touch-feedback">
                <CardHeader className="pb-2">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
                      <item.icon className="h-5 w-5 text-primary" />
                    </div>
                    <CardTitle className="text-base">{item.title}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent>
                  <CardDescription>{item.desc}</CardDescription>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>

        {/* Notificações de pedidos e configurações para admin */}
        {role === 'admin' && (
          <div className="mt-6 space-y-4">
            <PedidosMaterialCard showOnlyPending={true} />
            <ConfiguracoesCard />
          </div>
        )}

        {visibleItems.length === 0 && role && (
          <Card>
            <CardContent className="py-8 text-center">
              <p className="text-muted-foreground">
                Nenhuma função disponível para seu perfil.
              </p>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
