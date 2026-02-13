import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Loader2, BarChart3, Scissors, Package, AlertTriangle, Truck, MapPin, ChevronDown, ChevronRight, Users, DollarSign } from 'lucide-react';
import { useState, useMemo } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

interface FuncionarioProducao {
  nome: string;
  costura: number;
  dobra: number;
  valorCostura: number;
  valorDobra: number;
}

interface BairroProducao {
  bairroId: string | null;
  bairroNome: string;
  costura: number;
  dobra: number;
  valorTotal: number;
  funcionarios: FuncionarioProducao[];
}

export default function Relatorios() {
  const { user, role, loading: authLoading } = useAuth();
  const [openBairros, setOpenBairros] = useState<Set<string>>(new Set());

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

  // Busca produção detalhada por bairro
  const { data: producaoPorBairro, isLoading: isLoadingBairros } = useQuery({
    queryKey: ['producao-por-bairro'],
    queryFn: async () => {
      const [{ data: bairros }, { data: profiles }, { data: costuraData }, { data: dobraData }, { data: modelos }] = await Promise.all([
        supabase.from('bairros').select('*'),
        supabase.from('profiles').select('*'),
        supabase.from('producao_costura').select('costureira_id, quantidade, modelo_id'),
        supabase.from('producao_dobra').select('funcionaria_id, quantidade, modelo_id'),
        supabase.from('modelos_avental').select('id, valor_costura, valor_dobra'),
      ]);

      const modeloMap = new Map(modelos?.map(m => [m.id, m]) || []);

      const profileBairroMap = new Map<string, string | null>();
      const profileNomeMap = new Map<string, string>();
      profiles?.forEach(p => {
        profileBairroMap.set(p.id, p.bairro_id);
        profileNomeMap.set(p.id, p.nome);
      });

      const bairroMap = new Map<string | null, { costura: number; dobra: number; funcionarios: Map<string, { nome: string; costura: number; dobra: number; valorCostura: number; valorDobra: number }> }>();

      bairros?.forEach(b => {
        bairroMap.set(b.id, { costura: 0, dobra: 0, funcionarios: new Map() });
      });
      bairroMap.set(null, { costura: 0, dobra: 0, funcionarios: new Map() });

      costuraData?.forEach(c => {
        const bairroId = profileBairroMap.get(c.costureira_id) || null;
        const nome = profileNomeMap.get(c.costureira_id) || 'Desconhecido';
        const modelo = modeloMap.get(c.modelo_id);
        const valor = Number(modelo?.valor_costura || 0) * c.quantidade;
        
        if (!bairroMap.has(bairroId)) bairroMap.set(bairroId, { costura: 0, dobra: 0, funcionarios: new Map() });
        const bd = bairroMap.get(bairroId)!;
        bd.costura += c.quantidade;
        if (!bd.funcionarios.has(c.costureira_id)) bd.funcionarios.set(c.costureira_id, { nome, costura: 0, dobra: 0, valorCostura: 0, valorDobra: 0 });
        const f = bd.funcionarios.get(c.costureira_id)!;
        f.costura += c.quantidade;
        f.valorCostura += valor;
      });

      dobraData?.forEach(d => {
        const bairroId = profileBairroMap.get(d.funcionaria_id) || null;
        const nome = profileNomeMap.get(d.funcionaria_id) || 'Desconhecido';
        const modelo = modeloMap.get(d.modelo_id);
        const valor = Number(modelo?.valor_dobra || 0) * d.quantidade;
        
        if (!bairroMap.has(bairroId)) bairroMap.set(bairroId, { costura: 0, dobra: 0, funcionarios: new Map() });
        const bd = bairroMap.get(bairroId)!;
        bd.dobra += d.quantidade;
        if (!bd.funcionarios.has(d.funcionaria_id)) bd.funcionarios.set(d.funcionaria_id, { nome, costura: 0, dobra: 0, valorCostura: 0, valorDobra: 0 });
        const f = bd.funcionarios.get(d.funcionaria_id)!;
        f.dobra += d.quantidade;
        f.valorDobra += valor;
      });

      const bairroNomeMap = new Map(bairros?.map(b => [b.id, b.nome]) || []);
      const result: BairroProducao[] = [];
      bairroMap.forEach((data, bairroId) => {
        if (data.costura > 0 || data.dobra > 0) {
          const funcs = Array.from(data.funcionarios.values()).filter(f => f.costura > 0 || f.dobra > 0);
          result.push({
            bairroId,
            bairroNome: bairroId ? bairroNomeMap.get(bairroId) || 'Bairro Desconhecido' : 'Sem bairro',
            costura: data.costura,
            dobra: data.dobra,
            valorTotal: funcs.reduce((s, f) => s + f.valorCostura + f.valorDobra, 0),
            funcionarios: funcs,
          });
        }
      });

      return result.sort((a, b) => {
        if (!a.bairroId) return 1;
        if (!b.bairroId) return -1;
        return a.bairroNome.localeCompare(b.bairroNome);
      });
    },
  });

  const toggleBairro = (bairroNome: string) => {
    setOpenBairros(prev => {
      const next = new Set(prev);
      if (next.has(bairroNome)) {
        next.delete(bairroNome);
      } else {
        next.add(bairroNome);
      }
      return next;
    });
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

            {/* Produção por Bairro */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MapPin className="h-5 w-5" />
                  Produção por Bairro
                </CardTitle>
              </CardHeader>
              <CardContent>
                {isLoadingBairros ? (
                  <div className="flex justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : !producaoPorBairro || producaoPorBairro.length === 0 ? (
                  <p className="text-muted-foreground">Nenhuma produção registrada.</p>
                ) : (
                  <div className="space-y-2">
                    {producaoPorBairro.map((bairro) => (
                      <Collapsible
                        key={bairro.bairroNome}
                        open={openBairros.has(bairro.bairroNome)}
                        onOpenChange={() => toggleBairro(bairro.bairroNome)}
                      >
                        <CollapsibleTrigger asChild>
                          <Button
                            variant="ghost"
                            className="w-full justify-between px-3 py-3 h-auto font-medium hover:bg-muted/50"
                          >
                            <span className="flex items-center gap-2">
                              <MapPin className="h-4 w-4 text-primary" />
                              <span className="font-semibold">{bairro.bairroNome}</span>
                              <span className="text-xs text-muted-foreground font-normal">
                                ({bairro.funcionarios.length} funcionários)
                              </span>
                            </span>
                            <div className="flex items-center gap-4">
                              <div className="flex items-center gap-1 text-sm">
                                <Scissors className="h-3 w-3 text-primary" />
                                <span>{bairro.costura.toLocaleString()}</span>
                              </div>
                              <div className="flex items-center gap-1 text-sm">
                                <Package className="h-3 w-3 text-primary" />
                                <span>{bairro.dobra.toLocaleString()}</span>
                              </div>
                              <div className="flex items-center gap-1 text-sm font-semibold text-primary">
                                <DollarSign className="h-3 w-3" />
                                <span>R$ {bairro.valorTotal.toFixed(2)}</span>
                              </div>
                              {openBairros.has(bairro.bairroNome) ? (
                                <ChevronDown className="h-4 w-4 text-muted-foreground" />
                              ) : (
                                <ChevronRight className="h-4 w-4 text-muted-foreground" />
                              )}
                            </div>
                          </Button>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <div className="border rounded-md mt-1 overflow-hidden">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Funcionário</TableHead>
                                  <TableHead className="text-right">Costura</TableHead>
                                  <TableHead className="text-right">Dobra</TableHead>
                                  <TableHead className="text-right">Total</TableHead>
                                  <TableHead className="text-right">Valor</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {bairro.funcionarios.map((func, idx) => (
                                  <TableRow key={idx}>
                                    <TableCell className="font-medium">
                                      <span className="flex items-center gap-2">
                                        <Users className="h-3 w-3 text-muted-foreground" />
                                        {func.nome}
                                      </span>
                                    </TableCell>
                                    <TableCell className="text-right">{func.costura.toLocaleString()}</TableCell>
                                    <TableCell className="text-right">{func.dobra.toLocaleString()}</TableCell>
                                    <TableCell className="text-right font-semibold">
                                      {(func.costura + func.dobra).toLocaleString()}
                                    </TableCell>
                                    <TableCell className="text-right font-semibold text-primary">
                                      R$ {(func.valorCostura + func.valorDobra).toFixed(2)}
                                    </TableCell>
                                  </TableRow>
                                ))}
                                <TableRow className="bg-muted/50">
                                  <TableCell className="font-bold" colSpan={4}>Total do Bairro</TableCell>
                                  <TableCell className="text-right font-bold text-primary">
                                    R$ {bairro.valorTotal.toFixed(2)}
                                  </TableCell>
                                </TableRow>
                              </TableBody>
                            </Table>
                          </div>
                        </CollapsibleContent>
                      </Collapsible>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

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
