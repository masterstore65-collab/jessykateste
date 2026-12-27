import { Navigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { useQuery } from '@tanstack/react-query';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Loader2, BarChart3, Scissors, Package, AlertTriangle, Truck, MapPin,
  ChevronDown, ChevronRight, Users, DollarSign, FileSpreadsheet, FileText, Download
} from 'lucide-react';
import { useState, useMemo } from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { format, startOfMonth } from 'date-fns';
import { toast } from 'sonner';
import {
  exportarExcelMultiAbas,
  exportarCSVProducao,
  exportarPDFPlanilha,
  exportarAbaExcel,
  exportarAbaCSV,
  exportarAbaPDF,
  type AbaPlanilha,
  type DadosExportacaoPlanilha,
  type PlanilhaProducaoDiariaRow,
  type PlanilhaResumoPessoaRow,
  type PlanilhaMaterialRow,
  type PlanilhaPerdaRow,
} from '@/lib/exportPlanilhas';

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

const MOTIVO_LABELS: Record<string, string> = {
  defeito_tecido: 'Defeito no tecido',
  erro_costura: 'Erro de costura',
  erro_corte: 'Erro de corte',
  danificado_transporte: 'Danificado no transporte',
  extravio: 'Extravio',
  erro_dobra: 'Erro de dobra',
  outro_aprovado: 'Outro (aprovado)',
};

export default function Relatorios() {
  const { user, role, loading: authLoading } = useAuth();
  const [openBairros, setOpenBairros] = useState<Set<string>>(new Set());

  // Filtros das Planilhas de Produção
  const [dataInicio, setDataInicio] = useState(format(startOfMonth(new Date()), 'yyyy-MM-dd'));
  const [dataFim, setDataFim] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [filtroCidade, setFiltroCidade] = useState('todas');
  const [filtroBairro, setFiltroBairro] = useState('todos');
  const [filtroLote, setFiltroLote] = useState('todos');
  const [buscaPessoa, setBuscaPessoa] = useState('');

  const { data: rawData, isLoading } = useQuery({
    queryKey: ['relatorios-completos', dataInicio, dataFim],
    queryFn: async () => {
      const [
        bairrosRes,
        profilesRes,
        modelosRes,
        lotesRes,
        costuraRes,
        dobraRes,
        materialRes,
        perdasRes,
        pedidosRes,
      ] = await Promise.all([
        supabase.from('bairros').select('*').order('nome'),
        supabase.from('profiles').select('id, nome, bairro_id, pix_chave'),
        supabase.from('modelos_avental').select('id, nome, valor_costura, valor_dobra'),
        supabase.from('lotes').select('id, numero, semana, ano, descricao').order('numero', { ascending: false }),
        supabase
          .from('producao_costura')
          .select('id, data, costureira_id, modelo_id, lote_id, quantidade')
          .gte('data', dataInicio)
          .lte('data', dataFim)
          .order('data', { ascending: false }),
        supabase
          .from('producao_dobra')
          .select('id, data, funcionaria_id, modelo_id, lote_id, quantidade')
          .gte('data', dataInicio)
          .lte('data', dataFim)
          .order('data', { ascending: false }),
        supabase
          .from('controle_material')
          .select('id, data, bairro_id, lote_id, encarregada_id, quantidade_entregue, quantidade_recolhida')
          .gte('data', dataInicio)
          .lte('data', dataFim)
          .order('data', { ascending: false }),
        supabase
          .from('perdas')
          .select('id, data, responsavel_id, etapa, motivo, modelo_id, quantidade')
          .gte('data', dataInicio)
          .lte('data', dataFim)
          .order('data', { ascending: false }),
        supabase
          .from('pedidos_material')
          .select('id, created_at, solicitante_id, descricao, quantidade, urgente, status, respondido_em')
          .order('created_at', { ascending: false })
          .limit(200),
      ]);

      return {
        bairros: bairrosRes.data || [],
        profiles: profilesRes.data || [],
        modelos: modelosRes.data || [],
        lotes: lotesRes.data || [],
        costura: costuraRes.data || [],
        dobra: dobraRes.data || [],
        material: materialRes.data || [],
        perdas: perdasRes.data || [],
        pedidos: pedidosRes.data || [],
      };
    },
    enabled: !!user,
  });

  // Mapas de lookup
  const lookups = useMemo(() => {
    const bairroMap = new Map(
      rawData?.bairros.map((b) => [b.id, b.cidade ? `${b.cidade} — ${b.nome}` : b.nome]) || []
    );
    const bairroObjMap = new Map(rawData?.bairros.map((b) => [b.id, b]) || []);
    const cidadesUnicas = Array.from(
      new Set((rawData?.bairros || []).map((b) => b.cidade).filter(Boolean) as string[])
    ).sort();
    const profileMap = new Map(rawData?.profiles.map((p) => [p.id, p]) || []);
    const modeloMap = new Map(rawData?.modelos.map((m) => [m.id, m]) || []);
    const loteMap = new Map(rawData?.lotes.map((l) => [l.id, l.descricao || `Lote #${l.numero}`]) || []);
    return { bairroMap, bairroObjMap, cidadesUnicas, profileMap, modeloMap, loteMap };
  }, [rawData]);

  // Dados filtrados para as Planilhas
  const planilhaData = useMemo<DadosExportacaoPlanilha>(() => {
    const empty: DadosExportacaoPlanilha = {
      periodoLabel: `${dataInicio} a ${dataFim}`,
      producaoDiaria: [],
      resumoPessoa: [],
      controleMaterial: [],
      perdas: [],
    };
    if (!rawData) return empty;

    const { bairroMap, bairroObjMap, profileMap, modeloMap, loteMap } = lookups;

    const passaFiltro = (userId: string | null, loteId: string | null, bairroDireto?: string | null) => {
      const prof = userId ? profileMap.get(userId) : null;
      const bId = bairroDireto !== undefined ? bairroDireto : prof?.bairro_id || null;
      if (filtroCidade !== 'todas') {
        const bObj = bId ? bairroObjMap.get(bId) : null;
        if (!bObj || bObj.cidade !== filtroCidade) return false;
      }
      if (filtroBairro !== 'todos' && bId !== filtroBairro) return false;
      if (filtroLote !== 'todos' && loteId !== filtroLote) return false;
      if (buscaPessoa.trim() && userId) {
        const nome = (prof?.nome || '').toLowerCase();
        if (!nome.includes(buscaPessoa.trim().toLowerCase())) return false;
      }
      return true;
    };

    const producaoDiaria: PlanilhaProducaoDiariaRow[] = [];
    const resumoMap = new Map<string, PlanilhaResumoPessoaRow>();

    const ensureResumo = (uid: string) => {
      if (!resumoMap.has(uid)) {
        const prof = profileMap.get(uid);
        const bairroNome = prof?.bairro_id ? bairroMap.get(prof.bairro_id) || 'Sem bairro' : 'Sem bairro';
        resumoMap.set(uid, {
          funcionario: prof?.nome || 'Desconhecido',
          bairro: bairroNome,
          pixChave: prof?.pix_chave || '',
          qtdCostura: 0,
          qtdDobra: 0,
          valorCostura: 0,
          valorDobra: 0,
          valorTotal: 0,
        });
      }
      return resumoMap.get(uid)!;
    };

    rawData.costura.forEach((c) => {
      if (!passaFiltro(c.costureira_id, c.lote_id)) return;
      const prof = profileMap.get(c.costureira_id);
      const modelo = modeloMap.get(c.modelo_id);
      const valorUnit = Number(modelo?.valor_costura || 0);
      const valorTotal = c.quantidade * valorUnit;

      producaoDiaria.push({
        data: c.data,
        funcionario: prof?.nome || 'Desconhecido',
        etapa: 'Costura',
        bairro: prof?.bairro_id ? bairroMap.get(prof.bairro_id) || 'Sem bairro' : 'Sem bairro',
        lote: c.lote_id ? loteMap.get(c.lote_id) || '-' : 'Sem lote',
        modelo: modelo?.nome || 'Modelo',
        quantidade: c.quantidade,
        valorUnitario: valorUnit,
        valorTotal,
      });

      const r = ensureResumo(c.costureira_id);
      r.qtdCostura += c.quantidade;
      r.valorCostura += valorTotal;
      r.valorTotal += valorTotal;
    });

    rawData.dobra.forEach((d) => {
      if (!passaFiltro(d.funcionaria_id, d.lote_id)) return;
      const prof = profileMap.get(d.funcionaria_id);
      const modelo = modeloMap.get(d.modelo_id);
      const valorUnit = Number(modelo?.valor_dobra || 0);
      const valorTotal = d.quantidade * valorUnit;

      producaoDiaria.push({
        data: d.data,
        funcionario: prof?.nome || 'Desconhecido',
        etapa: 'Dobra',
        bairro: prof?.bairro_id ? bairroMap.get(prof.bairro_id) || 'Sem bairro' : 'Sem bairro',
        lote: d.lote_id ? loteMap.get(d.lote_id) || '-' : 'Sem lote',
        modelo: modelo?.nome || 'Modelo',
        quantidade: d.quantidade,
        valorUnitario: valorUnit,
        valorTotal,
      });

      const r = ensureResumo(d.funcionaria_id);
      r.qtdDobra += d.quantidade;
      r.valorDobra += valorTotal;
      r.valorTotal += valorTotal;
    });

    producaoDiaria.sort((a, b) => b.data.localeCompare(a.data));

    const controleMaterial: PlanilhaMaterialRow[] = rawData.material
      .filter((m) => passaFiltro(null, m.lote_id, m.bairro_id))
      .map((m) => ({
        data: m.data,
        bairro: bairroMap.get(m.bairro_id) || 'Desconhecido',
        lote: m.lote_id ? loteMap.get(m.lote_id) || '-' : 'Sem lote',
        encarregada: m.encarregada_id ? profileMap.get(m.encarregada_id)?.nome || '-' : '-',
        entregue: m.quantidade_entregue,
        recolhido: m.quantidade_recolhida,
        saldoCampo: m.quantidade_entregue - m.quantidade_recolhida,
      }))
      .sort((a, b) => {
        const cmpBairro = a.bairro.localeCompare(b.bairro, 'pt-BR');
        if (cmpBairro !== 0) return cmpBairro;
        return b.data.localeCompare(a.data);
      });

    const perdas: PlanilhaPerdaRow[] = rawData.perdas
      .filter((p) => passaFiltro(p.responsavel_id, null))
      .map((p) => ({
        data: p.data,
        responsavel: profileMap.get(p.responsavel_id)?.nome || 'Desconhecido',
        etapa: p.etapa === 'costura' ? 'Costura' : 'Dobra',
        motivo: MOTIVO_LABELS[p.motivo] || p.motivo,
        modelo: p.modelo_id ? modeloMap.get(p.modelo_id)?.nome || '-' : '-',
        quantidade: p.quantidade,
      }));

    const statusPedidoLabel: Record<string, string> = {
      pendente: 'Pendente de Aprovação',
      aprovado: 'Aguardando Despacho',
      em_rota: 'Saiu para Entrega',
      entregue: 'Despachado / Entregue',
      recusado: 'Recusado',
    };

    const pedidosDespacho = rawData.pedidos
      .filter((p) => {
        const prof = profileMap.get(p.solicitante_id);
        const bId = prof?.bairro_id || null;
        if (filtroCidade !== 'todas') {
          const bObj = bId ? bairroObjMap.get(bId) : null;
          if (!bObj || bObj.cidade !== filtroCidade) return false;
        }
        if (filtroBairro !== 'todos' && bId !== filtroBairro) return false;
        if (buscaPessoa.trim() && !(prof?.nome || '').toLowerCase().includes(buscaPessoa.trim().toLowerCase())) return false;
        return true;
      })
      .map((p) => {
        const prof = profileMap.get(p.solicitante_id);
        const bairroNome = prof?.bairro_id ? bairroMap.get(prof.bairro_id) || 'Sem bairro' : 'Sem bairro';
        return {
          data: p.created_at ? p.created_at.slice(0, 10) : '-',
          solicitante: prof?.nome || 'Desconhecido',
          bairro: bairroNome,
          material: p.descricao,
          quantidade: p.quantidade,
          urgente: p.urgente ? 'SIM' : 'Não',
          status: statusPedidoLabel[p.status] || p.status,
          despachadoEm: p.respondido_em ? p.respondido_em.slice(0, 10) : '-',
        };
      })
      .sort((a, b) => {
        const cmpBairro = a.bairro.localeCompare(b.bairro, 'pt-BR');
        if (cmpBairro !== 0) return cmpBairro;
        if (a.urgente !== b.urgente) return a.urgente === 'SIM' ? -1 : 1;
        return b.data.localeCompare(a.data);
      });

    return {
      periodoLabel: `${dataInicio} até ${dataFim}`,
      producaoDiaria,
      resumoPessoa: Array.from(resumoMap.values()).sort((a, b) => b.valorTotal - a.valorTotal),
      controleMaterial,
      perdas,
      pedidosDespacho,
    };
  }, [rawData, lookups, dataInicio, dataFim, filtroCidade, filtroBairro, filtroLote, buscaPessoa]);

  // Totais gerais dos cards
  const stats = useMemo(() => {
    const totalCostura = planilhaData.producaoDiaria
      .filter((r) => r.etapa === 'Costura')
      .reduce((s, r) => s + r.quantidade, 0);
    const totalDobra = planilhaData.producaoDiaria
      .filter((r) => r.etapa === 'Dobra')
      .reduce((s, r) => s + r.quantidade, 0);
    const totalValorPagar = planilhaData.resumoPessoa.reduce((s, r) => s + r.valorTotal, 0);
    const totalPerdas = planilhaData.perdas.reduce((s, r) => s + r.quantidade, 0);
    const totalEntregue = planilhaData.controleMaterial.reduce((s, r) => s + r.entregue, 0);
    const totalRecolhido = planilhaData.controleMaterial.reduce((s, r) => s + r.recolhido, 0);

    return {
      totalCostura,
      totalDobra,
      totalValorPagar,
      totalPerdas,
      totalEntregue,
      totalRecolhido,
      saldoMaterial: totalEntregue - totalRecolhido,
    };
  }, [planilhaData]);

  // Agrupamento por bairro
  const producaoPorBairro = useMemo<BairroProducao[]>(() => {
    if (!rawData) return [];
    const { bairroMap, profileMap, modeloMap } = lookups;

    const map = new Map<string, BairroProducao>();
    planilhaData.producaoDiaria.forEach((row) => {
      if (!map.has(row.bairro)) {
        map.set(row.bairro, {
          bairroId: row.bairro === 'Sem bairro' ? null : row.bairro,
          bairroNome: row.bairro,
          costura: 0,
          dobra: 0,
          valorTotal: 0,
          funcionarios: [],
        });
      }
      const b = map.get(row.bairro)!;
      if (row.etapa === 'Costura') b.costura += row.quantidade;
      else b.dobra += row.quantidade;
      b.valorTotal += row.valorTotal;

      let func = b.funcionarios.find((f) => f.nome === row.funcionario);
      if (!func) {
        func = { nome: row.funcionario, costura: 0, dobra: 0, valorCostura: 0, valorDobra: 0 };
        b.funcionarios.push(func);
      }
      if (row.etapa === 'Costura') {
        func.costura += row.quantidade;
        func.valorCostura += row.valorTotal;
      } else {
        func.dobra += row.quantidade;
        func.valorDobra += row.valorTotal;
      }
    });

    void bairroMap;
    void profileMap;
    void modeloMap;

    return Array.from(map.values()).sort((a, b) => a.bairroNome.localeCompare(b.bairroNome));
  }, [rawData, lookups, planilhaData.producaoDiaria]);

  const toggleBairro = (bairroNome: string) => {
    setOpenBairros((prev) => {
      const next = new Set(prev);
      if (next.has(bairroNome)) next.delete(bairroNome);
      else next.add(bairroNome);
      return next;
    });
  };

  const handleExportExcel = () => {
    exportarExcelMultiAbas(planilhaData);
    toast.success('Planilha Excel (4 abas) gerada com sucesso!');
  };

  const handleExportCSV = () => {
    exportarCSVProducao(planilhaData);
    toast.success('Arquivo CSV exportado com sucesso!');
  };

  const handleExportPDF = () => {
    exportarPDFPlanilha(planilhaData);
  };

  const renderTabExportBar = (aba: AbaPlanilha, label: string) => (
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 bg-muted/30 p-2.5 rounded-md border">
      <span className="text-xs font-medium text-muted-foreground">
        Baixar somente <strong>{label}</strong>:
      </span>
      <div className="flex flex-wrap gap-1.5">
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => { exportarAbaExcel(planilhaData, aba); toast.success(`Excel de ${label} baixado!`); }}
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
          Excel
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => { exportarAbaCSV(planilhaData, aba); toast.success(`CSV de ${label} baixado!`); }}
        >
          <Download className="h-3.5 w-3.5" />
          CSV
        </Button>
        <Button
          size="sm"
          variant="outline"
          className="h-7 text-xs gap-1"
          onClick={() => exportarAbaPDF(planilhaData, aba)}
        >
          <FileText className="h-3.5 w-3.5" />
          PDF / Imprimir
        </Button>
      </div>
    </div>
  );

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  const allowedRoles = ['admin', 'encarregada'];
  if (role && !allowedRoles.includes(role)) {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="min-h-screen bg-background">
      <PageHeader title="Planilhas & Relatórios" subtitle="Produção, fechamento PIX, material e exportação" />

      <main className="container py-6 space-y-6">
        {/* Barra de Filtros e Exportação */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <CardTitle className="text-base flex items-center gap-2">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                Filtros e Exportação de Planilhas
              </CardTitle>
              <div className="flex flex-wrap gap-2">
                <Button onClick={handleExportExcel} size="sm" className="gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white">
                  <FileSpreadsheet className="h-4 w-4" />
                  Exportar Excel (4 Abas)
                </Button>
                <Button onClick={handleExportCSV} size="sm" variant="outline" className="gap-1.5">
                  <Download className="h-4 w-4" />
                  CSV
                </Button>
                <Button onClick={handleExportPDF} size="sm" variant="outline" className="gap-1.5">
                  <FileText className="h-4 w-4" />
                  Exportar PDF
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label className="text-xs">Data Início</Label>
                <Input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Data Fim</Label>
                <Input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Cidade</Label>
                <Select value={filtroCidade} onValueChange={(v) => { setFiltroCidade(v); setFiltroBairro('todos'); }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Todas as cidades" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todas">Todas as cidades</SelectItem>
                    {lookups.cidadesUnicas.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Bairro</Label>
                <Select value={filtroBairro} onValueChange={setFiltroBairro}>
                  <SelectTrigger>
                    <SelectValue placeholder="Todos os bairros" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os bairros</SelectItem>
                    {rawData?.bairros
                      .filter((b) => filtroCidade === 'todas' || b.cidade === filtroCidade)
                      .map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.cidade ? `${b.cidade} — ${b.nome}` : b.nome}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Lote</Label>
                <Select value={filtroLote} onValueChange={setFiltroLote}>
                  <SelectTrigger>
                    <SelectValue placeholder="Todos os lotes" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os lotes</SelectItem>
                    {rawData?.lotes.map((l) => (
                      <SelectItem key={l.id} value={l.id}>{l.descricao || `Lote #${l.numero}`}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Costureira / Funcionária</Label>
                <Input
                  value={buscaPessoa}
                  onChange={(e) => setBuscaPessoa(e.target.value)}
                  placeholder="Buscar por nome..."
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {isLoading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <>
            {/* Cards Resumo do Período */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Scissors className="h-4 w-4 text-primary" />
                    Costura no Período
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{stats.totalCostura.toLocaleString('pt-BR')}</p>
                  <p className="text-xs text-muted-foreground">peças costuradas</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Package className="h-4 w-4 text-primary" />
                    Dobra no Período
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold">{stats.totalDobra.toLocaleString('pt-BR')}</p>
                  <p className="text-xs text-muted-foreground">peças dobradas/embaladas</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                    Perdas no Período
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold text-destructive">{stats.totalPerdas.toLocaleString('pt-BR')}</p>
                  <p className="text-xs text-muted-foreground">unidades perdidas (sem pagamento)</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <DollarSign className="h-4 w-4 text-emerald-600" />
                    Custo de Produção
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold text-emerald-600">R$ {stats.totalValorPagar.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">Saldo campo: {stats.saldoMaterial.toLocaleString('pt-BR')} pçs</p>
                </CardContent>
              </Card>
            </div>

            {/* PLANILHAS INTERATIVAS EM ABAS */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-5 w-5 text-primary" />
                  Planilhas de Produção
                </CardTitle>
              </CardHeader>
              <CardContent>
                <Tabs defaultValue="diaria" className="w-full">
                  <TabsList className="grid w-full grid-cols-2 md:grid-cols-5 mb-4 h-auto">
                    <TabsTrigger value="diaria">Produção Diária ({planilhaData.producaoDiaria.length})</TabsTrigger>
                    <TabsTrigger value="fechamento">Fechamento PIX ({planilhaData.resumoPessoa.length})</TabsTrigger>
                    <TabsTrigger value="material">Material & Campo ({planilhaData.controleMaterial.length})</TabsTrigger>
                    <TabsTrigger value="pedidos">Pedidos & Despachos ({(planilhaData.pedidosDespacho || []).length})</TabsTrigger>
                    <TabsTrigger value="perdas">Perdas ({planilhaData.perdas.length})</TabsTrigger>
                  </TabsList>

                  {/* ABA 1: PRODUÇÃO DIÁRIA */}
                  <TabsContent value="diaria">
                    {renderTabExportBar('diaria', 'Produção Diária')}
                    <div className="border rounded-md overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Data</TableHead>
                            <TableHead>Funcionária</TableHead>
                            <TableHead>Etapa</TableHead>
                            <TableHead>Bairro</TableHead>
                            <TableHead>Lote</TableHead>
                            <TableHead>Modelo</TableHead>
                            <TableHead className="text-right">Qtd</TableHead>
                            <TableHead className="text-right">Unit (R$)</TableHead>
                            <TableHead className="text-right">Total (R$)</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {planilhaData.producaoDiaria.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={9} className="text-center py-6 text-muted-foreground">
                                Nenhum lançamento no período/filtros selecionados.
                              </TableCell>
                            </TableRow>
                          ) : (
                            planilhaData.producaoDiaria.map((r, i) => (
                              <TableRow key={i}>
                                <TableCell className="whitespace-nowrap">{r.data}</TableCell>
                                <TableCell className="font-medium">{r.funcionario}</TableCell>
                                <TableCell>{r.etapa}</TableCell>
                                <TableCell>{r.bairro}</TableCell>
                                <TableCell className="whitespace-nowrap">{r.lote}</TableCell>
                                <TableCell>{r.modelo}</TableCell>
                                <TableCell className="text-right font-semibold">{r.quantidade.toLocaleString('pt-BR')}</TableCell>
                                <TableCell className="text-right">R$ {r.valorUnitario.toFixed(2)}</TableCell>
                                <TableCell className="text-right font-semibold text-primary">R$ {r.valorTotal.toFixed(2)}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* ABA 2: FECHAMENTO PIX */}
                  <TabsContent value="fechamento">
                    {renderTabExportBar('fechamento', 'Fechamento PIX')}
                    <div className="border rounded-md overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Funcionária</TableHead>
                            <TableHead>Bairro</TableHead>
                            <TableHead>Chave PIX</TableHead>
                            <TableHead className="text-right">Qtd Costura</TableHead>
                            <TableHead className="text-right">Qtd Dobra</TableHead>
                            <TableHead className="text-right">Valor Costura</TableHead>
                            <TableHead className="text-right">Valor Dobra</TableHead>
                            <TableHead className="text-right">Total a Pagar</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {planilhaData.resumoPessoa.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} className="text-center py-6 text-muted-foreground">
                                Sem produção para fechamento neste período.
                              </TableCell>
                            </TableRow>
                          ) : (
                            <>
                              {planilhaData.resumoPessoa.map((r, i) => (
                                <TableRow key={i}>
                                  <TableCell className="font-medium">{r.funcionario}</TableCell>
                                  <TableCell>{r.bairro}</TableCell>
                                  <TableCell className="font-mono text-xs">{r.pixChave || 'Não cadastrada'}</TableCell>
                                  <TableCell className="text-right">{r.qtdCostura.toLocaleString('pt-BR')}</TableCell>
                                  <TableCell className="text-right">{r.qtdDobra.toLocaleString('pt-BR')}</TableCell>
                                  <TableCell className="text-right">R$ {r.valorCostura.toFixed(2)}</TableCell>
                                  <TableCell className="text-right">R$ {r.valorDobra.toFixed(2)}</TableCell>
                                  <TableCell className="text-right font-bold text-emerald-600">R$ {r.valorTotal.toFixed(2)}</TableCell>
                                </TableRow>
                              ))}
                              <TableRow className="bg-muted/60 font-bold">
                                <TableCell colSpan={3}>TOTAL GERAL DO PERÍODO</TableCell>
                                <TableCell className="text-right">{stats.totalCostura.toLocaleString('pt-BR')}</TableCell>
                                <TableCell className="text-right">{stats.totalDobra.toLocaleString('pt-BR')}</TableCell>
                                <TableCell colSpan={2}></TableCell>
                                <TableCell className="text-right text-emerald-700">R$ {stats.totalValorPagar.toFixed(2)}</TableCell>
                              </TableRow>
                            </>
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* ABA 3: MATERIAL & CAMPO */}
                  <TabsContent value="material">
                    {renderTabExportBar('material', 'Material & Campo')}
                    {planilhaData.controleMaterial.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {Array.from(
                          planilhaData.controleMaterial.reduce((acc, m) => {
                            const cur = acc.get(m.bairro) || { entregue: 0, recolhido: 0, saldo: 0 };
                            cur.entregue += m.entregue;
                            cur.recolhido += m.recolhido;
                            cur.saldo += m.saldoCampo;
                            acc.set(m.bairro, cur);
                            return acc;
                          }, new Map<string, { entregue: number; recolhido: number; saldo: number }>())
                        ).map(([rota, info]) => (
                          <div key={rota} className="text-xs bg-muted/50 border rounded-md px-2.5 py-1.5 flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-primary" />
                            <span className="font-semibold">{rota}:</span>
                            <span>Entregue {info.entregue} | Recolhido {info.recolhido} | <strong>Saldo {info.saldo}</strong></span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="border rounded-md overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Data</TableHead>
                            <TableHead>Bairro</TableHead>
                            <TableHead>Lote</TableHead>
                            <TableHead>Encarregada</TableHead>
                            <TableHead className="text-right">Entregue</TableHead>
                            <TableHead className="text-right">Recolhido</TableHead>
                            <TableHead className="text-right">Saldo em Campo</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {planilhaData.controleMaterial.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={7} className="text-center py-6 text-muted-foreground">
                                Sem movimentação de material no período.
                              </TableCell>
                            </TableRow>
                          ) : (
                            planilhaData.controleMaterial.map((m, i) => (
                              <TableRow key={i}>
                                <TableCell>{m.data}</TableCell>
                                <TableCell className="font-medium">{m.bairro}</TableCell>
                                <TableCell>{m.lote}</TableCell>
                                <TableCell>{m.encarregada}</TableCell>
                                <TableCell className="text-right">{m.entregue.toLocaleString('pt-BR')}</TableCell>
                                <TableCell className="text-right">{m.recolhido.toLocaleString('pt-BR')}</TableCell>
                                <TableCell className="text-right font-bold">{m.saldoCampo.toLocaleString('pt-BR')}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* ABA 4: PEDIDOS & DESPACHOS */}
                  <TabsContent value="pedidos">
                    {renderTabExportBar('pedidos', 'Pedidos & Despachos')}
                    {(planilhaData.pedidosDespacho || []).length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {Array.from(
                          (planilhaData.pedidosDespacho || []).reduce((acc, p) => {
                            const cur = acc.get(p.bairro) || { pedidos: 0, qtd: 0 };
                            cur.pedidos += 1;
                            cur.qtd += p.quantidade;
                            acc.set(p.bairro, cur);
                            return acc;
                          }, new Map<string, { pedidos: number; qtd: number }>())
                        ).map(([rota, info]) => (
                          <div key={rota} className="text-xs bg-muted/50 border rounded-md px-2.5 py-1.5 flex items-center gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-primary" />
                            <span className="font-semibold">{rota}:</span>
                            <span>{info.pedidos} pedido(s) ({info.qtd} itens)</span>
                          </div>
                        ))}
                      </div>
                    )}
                    <div className="border rounded-md overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Data Pedido</TableHead>
                            <TableHead>Solicitante</TableHead>
                            <TableHead>Bairro</TableHead>
                            <TableHead>Material</TableHead>
                            <TableHead className="text-right">Qtd</TableHead>
                            <TableHead>Urgente</TableHead>
                            <TableHead>Status / Despacho</TableHead>
                            <TableHead>Data Resposta</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(planilhaData.pedidosDespacho || []).length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={8} className="text-center py-6 text-muted-foreground">
                                Nenhum pedido de material encontrado.
                              </TableCell>
                            </TableRow>
                          ) : (
                            (planilhaData.pedidosDespacho || []).map((p, i) => (
                              <TableRow key={i}>
                                <TableCell>{p.data}</TableCell>
                                <TableCell className="font-medium">{p.solicitante}</TableCell>
                                <TableCell>{p.bairro}</TableCell>
                                <TableCell>{p.material}</TableCell>
                                <TableCell className="text-right font-semibold">{p.quantidade}</TableCell>
                                <TableCell className={p.urgente === 'SIM' ? 'text-destructive font-bold' : ''}>{p.urgente}</TableCell>
                                <TableCell className="font-medium">{p.status}</TableCell>
                                <TableCell>{p.despachadoEm}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>

                  {/* ABA 5: PERDAS */}
                  <TabsContent value="perdas">
                    {renderTabExportBar('perdas', 'Perdas')}
                    <div className="border rounded-md overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead>Data</TableHead>
                            <TableHead>Responsável</TableHead>
                            <TableHead>Etapa</TableHead>
                            <TableHead>Motivo</TableHead>
                            <TableHead>Modelo</TableHead>
                            <TableHead className="text-right">Quantidade</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {planilhaData.perdas.length === 0 ? (
                            <TableRow>
                              <TableCell colSpan={6} className="text-center py-6 text-muted-foreground">
                                Nenhuma perda registrada no período.
                              </TableCell>
                            </TableRow>
                          ) : (
                            planilhaData.perdas.map((p, i) => (
                              <TableRow key={i}>
                                <TableCell>{p.data}</TableCell>
                                <TableCell className="font-medium">{p.responsavel}</TableCell>
                                <TableCell>{p.etapa}</TableCell>
                                <TableCell>{p.motivo}</TableCell>
                                <TableCell>{p.modelo}</TableCell>
                                <TableCell className="text-right font-bold text-destructive">{p.quantidade.toLocaleString('pt-BR')}</TableCell>
                              </TableRow>
                            ))
                          )}
                        </TableBody>
                      </Table>
                    </div>
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>

            {/* Produção por Bairro (Visão Agrupada) */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <MapPin className="h-5 w-5" />
                  Resumo Agrupado por Bairro
                </CardTitle>
              </CardHeader>
              <CardContent>
                {producaoPorBairro.length === 0 ? (
                  <p className="text-muted-foreground text-sm">Nenhuma produção registrada no período.</p>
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
                                <span>{bairro.costura.toLocaleString('pt-BR')}</span>
                              </div>
                              <div className="flex items-center gap-1 text-sm">
                                <Package className="h-3 w-3 text-primary" />
                                <span>{bairro.dobra.toLocaleString('pt-BR')}</span>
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
                                    <TableCell className="text-right">{func.costura.toLocaleString('pt-BR')}</TableCell>
                                    <TableCell className="text-right">{func.dobra.toLocaleString('pt-BR')}</TableCell>
                                    <TableCell className="text-right font-semibold">
                                      {(func.costura + func.dobra).toLocaleString('pt-BR')}
                                    </TableCell>
                                    <TableCell className="text-right font-semibold text-primary">
                                      R$ {(func.valorCostura + func.valorDobra).toFixed(2)}
                                    </TableCell>
                                  </TableRow>
                                ))}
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
          </>
        )}
      </main>
    </div>
  );
}
