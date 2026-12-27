import { format } from 'date-fns';
import * as XLSX from 'xlsx';

export interface PlanilhaProducaoDiariaRow {
  data: string;
  funcionario: string;
  etapa: 'Costura' | 'Dobra';
  bairro: string;
  lote: string;
  modelo: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
}

export interface PlanilhaResumoPessoaRow {
  funcionario: string;
  bairro: string;
  pixChave: string;
  qtdCostura: number;
  qtdDobra: number;
  valorCostura: number;
  valorDobra: number;
  valorTotal: number;
}

export interface PlanilhaMaterialRow {
  data: string;
  bairro: string;
  lote: string;
  encarregada: string;
  entregue: number;
  recolhido: number;
  saldoCampo: number;
}

export interface PlanilhaPerdaRow {
  data: string;
  responsavel: string;
  etapa: string;
  motivo: string;
  modelo: string;
  quantidade: number;
}

export interface PlanilhaPedidoDespachoRow {
  data: string;
  solicitante: string;
  bairro: string;
  material: string;
  quantidade: number;
  urgente: string;
  status: string;
  despachadoEm: string;
}

export interface DadosExportacaoPlanilha {
  periodoLabel: string;
  producaoDiaria: PlanilhaProducaoDiariaRow[];
  resumoPessoa: PlanilhaResumoPessoaRow[];
  controleMaterial: PlanilhaMaterialRow[];
  perdas: PlanilhaPerdaRow[];
  pedidosDespacho?: PlanilhaPedidoDespachoRow[];
}

export type AbaPlanilha = 'diaria' | 'fechamento' | 'material' | 'pedidos' | 'perdas';

function getTabTableData(dados: DadosExportacaoPlanilha, aba: AbaPlanilha) {
  switch (aba) {
    case 'diaria':
      return {
        titulo: 'Producao Diaria',
        arquivo: 'producao_diaria',
        headers: ['Data', 'Funcionário', 'Etapa', 'Bairro', 'Lote', 'Modelo', 'Quantidade', 'Valor Unit (R$)', 'Total (R$)'],
        numericCols: [6, 7, 8],
        rows: dados.producaoDiaria.map((r) => [
          r.data,
          r.funcionario,
          r.etapa,
          r.bairro,
          r.lote,
          r.modelo,
          r.quantidade,
          Number(r.valorUnitario.toFixed(2)),
          Number(r.valorTotal.toFixed(2)),
        ]),
      };
    case 'fechamento':
      return {
        titulo: 'Fechamento PIX',
        arquivo: 'fechamento_pix',
        headers: ['Funcionário', 'Bairro', 'Chave PIX', 'Qtd Costura', 'Qtd Dobra', 'Valor Costura (R$)', 'Valor Dobra (R$)', 'Total a Receber (R$)'],
        numericCols: [3, 4, 5, 6, 7],
        rows: dados.resumoPessoa.map((r) => [
          r.funcionario,
          r.bairro,
          r.pixChave || 'Não cadastrada',
          r.qtdCostura,
          r.qtdDobra,
          Number(r.valorCostura.toFixed(2)),
          Number(r.valorDobra.toFixed(2)),
          Number(r.valorTotal.toFixed(2)),
        ]),
      };
    case 'material':
      return {
        titulo: 'Material e Campo',
        arquivo: 'material_campo',
        headers: ['Data', 'Bairro', 'Lote', 'Encarregada', 'Entregue', 'Recolhido', 'Saldo em Campo'],
        numericCols: [4, 5, 6],
        rows: dados.controleMaterial.map((r) => [
          r.data,
          r.bairro,
          r.lote,
          r.encarregada,
          r.entregue,
          r.recolhido,
          r.saldoCampo,
        ]),
      };
    case 'pedidos':
      return {
        titulo: 'Pedidos e Despachos',
        arquivo: 'pedidos_despachos',
        headers: ['Data Pedido', 'Solicitante', 'Bairro', 'Material', 'Quantidade', 'Urgente', 'Status / Despacho', 'Data Resposta'],
        numericCols: [4],
        rows: (dados.pedidosDespacho || []).map((r) => [
          r.data,
          r.solicitante,
          r.bairro,
          r.material,
          r.quantidade,
          r.urgente,
          r.status,
          r.despachadoEm,
        ]),
      };
    case 'perdas':
      return {
        titulo: 'Controle de Perdas',
        arquivo: 'controle_perdas',
        headers: ['Data', 'Responsável', 'Etapa', 'Motivo', 'Modelo', 'Quantidade'],
        numericCols: [5],
        rows: dados.perdas.map((r) => [
          r.data,
          r.responsavel,
          r.etapa,
          r.motivo,
          r.modelo,
          r.quantidade,
        ]),
      };
  }
}

function makeSheet(headers: string[], rows: (string | number)[][]) {
  const aoa = [headers, ...rows];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = headers.map((h, i) => {
    const maxLen = Math.max(
      h.length,
      ...rows.map((r) => String(r[i] ?? '').length)
    );
    return { wch: Math.min(40, Math.max(12, maxLen + 3)) };
  });
  return ws;
}

/**
 * Exporta arquivo Excel .xlsx nativo (sem avisos de formato no Excel) com todas as 5 abas.
 */
export function exportarExcelMultiAbas(dados: DadosExportacaoPlanilha) {
  const wb = XLSX.utils.book_new();
  const abas: AbaPlanilha[] = ['diaria', 'fechamento', 'material', 'pedidos', 'perdas'];

  abas.forEach((aba) => {
    const { titulo, headers, rows } = getTabTableData(dados, aba);
    const ws = makeSheet(headers, rows);
    XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31));
  });

  const stamp = format(new Date(), 'yyyy-MM-dd_HHmm');
  XLSX.writeFile(wb, `planilha_completa_avental_flow_${stamp}.xlsx`);
}

/**
 * Exporta uma única aba em formato .xlsx nativo.
 */
export function exportarAbaExcel(dados: DadosExportacaoPlanilha, aba: AbaPlanilha) {
  const { titulo, arquivo, headers, rows } = getTabTableData(dados, aba);
  const wb = XLSX.utils.book_new();
  const ws = makeSheet(headers, rows);
  XLSX.utils.book_append_sheet(wb, ws, titulo.slice(0, 31));

  const stamp = format(new Date(), 'yyyy-MM-dd_HHmm');
  XLSX.writeFile(wb, `${arquivo}_${stamp}.xlsx`);
}

export function exportarCSVProducao(dados: DadosExportacaoPlanilha) {
  exportarAbaCSV(dados, 'diaria');
}

export function exportarAbaCSV(dados: DadosExportacaoPlanilha, aba: AbaPlanilha) {
  const { arquivo, headers, rows } = getTabTableData(dados, aba);
  const lines = rows.map((row) =>
    row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(';')
  );
  const csv = '\uFEFF' + [headers.join(';'), ...lines].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const stamp = format(new Date(), 'yyyy-MM-dd_HHmm');
  link.href = url;
  link.download = `${arquivo}_${stamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function escapeHtml(val: string | number | null | undefined) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function exportarAbaPDF(dados: DadosExportacaoPlanilha, aba: AbaPlanilha) {
  const { titulo, headers, rows, numericCols } = getTabTableData(dados, aba);
  const ths = headers.map((h, i) => `<th class="${numericCols.includes(i) ? 'num' : ''}">${escapeHtml(h)}</th>`).join('');
  const trs = rows
    .map((r) => `<tr>${r.map((v, i) => `<td class="${numericCols.includes(i) ? 'num' : ''}">${escapeHtml(v)}</td>`).join('')}</tr>`)
    .join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(titulo)} — Avental Flow</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; margin: 24px; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; color: #0f766e; }
    .meta { font-size: 11px; color: #4b5563; margin-bottom: 14px; border-bottom: 2px solid #0f766e; padding-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: bold; font-size: 11px; }
    td.num, th.num { text-align: right; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>Avental Flow — ${escapeHtml(titulo)}</h1>
  <div class="meta">Período: <strong>${escapeHtml(dados.periodoLabel)}</strong> &nbsp;|&nbsp; Emitido em: <strong>${format(new Date(), 'dd/MM/yyyy HH:mm')}</strong></div>
  <table>
    <thead><tr>${ths}</tr></thead>
    <tbody>${trs || `<tr><td colspan="${headers.length}">Sem registros</td></tr>`}</tbody>
  </table>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=980,height=720');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}

export function exportarPDFPlanilha(dados: DadosExportacaoPlanilha) {
  const totalPecasCostura = dados.resumoPessoa.reduce((s, r) => s + r.qtdCostura, 0);
  const totalPecasDobra = dados.resumoPessoa.reduce((s, r) => s + r.qtdDobra, 0);
  const totalValorGeral = dados.resumoPessoa.reduce((s, r) => s + r.valorTotal, 0);
  const totalPerdas = dados.perdas.reduce((s, r) => s + r.quantidade, 0);

  const resumoRowsHtml = dados.resumoPessoa
    .map(
      (r) => `
      <tr>
        <td>${escapeHtml(r.funcionario)}</td>
        <td>${escapeHtml(r.bairro)}</td>
        <td>${escapeHtml(r.pixChave || '-')}</td>
        <td class="num">${r.qtdCostura.toLocaleString('pt-BR')}</td>
        <td class="num">${r.qtdDobra.toLocaleString('pt-BR')}</td>
        <td class="num">R$ ${r.valorTotal.toFixed(2)}</td>
      </tr>`
    )
    .join('');

  const pedidosRowsHtml = (dados.pedidosDespacho || [])
    .map(
      (p) => `
      <tr>
        <td>${escapeHtml(p.data)}</td>
        <td>${escapeHtml(p.solicitante)}</td>
        <td>${escapeHtml(p.bairro)}</td>
        <td>${escapeHtml(p.material)}</td>
        <td class="num">${p.quantidade}</td>
        <td>${escapeHtml(p.status)}</td>
      </tr>`
    )
    .join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Relatório Completo — Avental Flow</title>
  <style>
    body { font-family: Arial, sans-serif; color: #111827; margin: 24px; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px 0; color: #0f766e; }
    .meta { font-size: 11px; color: #4b5563; margin-bottom: 16px; border-bottom: 2px solid #0f766e; padding-bottom: 8px; }
    .kpis { display: flex; gap: 12px; margin-bottom: 18px; }
    .kpi { border: 1px solid #d1d5db; border-radius: 6px; padding: 8px 12px; flex: 1; }
    .kpi-label { font-size: 10px; color: #6b7280; text-transform: uppercase; }
    .kpi-val { font-size: 15px; font-weight: bold; margin-top: 2px; }
    h2 { font-size: 14px; margin: 18px 0 8px 0; color: #1f2937; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { border: 1px solid #d1d5db; padding: 6px 8px; text-align: left; }
    th { background: #f3f4f6; font-weight: bold; font-size: 11px; }
    td.num, th.num { text-align: right; }
    tfoot td { font-weight: bold; background: #ecfdf5; }
    @media print { body { margin: 10mm; } }
  </style>
</head>
<body>
  <h1>Avental Flow — Planilha Oficial de Produção</h1>
  <div class="meta">
    Período: <strong>${escapeHtml(dados.periodoLabel)}</strong> &nbsp;|&nbsp;
    Emitido em: <strong>${format(new Date(), 'dd/MM/yyyy HH:mm')}</strong>
  </div>

  <div class="kpis">
    <div class="kpi"><div class="kpi-label">Total Costura</div><div class="kpi-val">${totalPecasCostura.toLocaleString('pt-BR')} pçs</div></div>
    <div class="kpi"><div class="kpi-label">Total Dobra</div><div class="kpi-val">${totalPecasDobra.toLocaleString('pt-BR')} pçs</div></div>
    <div class="kpi"><div class="kpi-label">Total Perdas</div><div class="kpi-val">${totalPerdas.toLocaleString('pt-BR')} pçs</div></div>
    <div class="kpi"><div class="kpi-label">Total a Pagar</div><div class="kpi-val">R$ ${totalValorGeral.toFixed(2)}</div></div>
  </div>

  <h2>1. Fechamento por Funcionária (PIX)</h2>
  <table>
    <thead>
      <tr>
        <th>Funcionária</th>
        <th>Bairro</th>
        <th>Chave PIX</th>
        <th class="num">Costura</th>
        <th class="num">Dobra</th>
        <th class="num">Total (R$)</th>
      </tr>
    </thead>
    <tbody>${resumoRowsHtml || '<tr><td colspan="6">Sem registros no período</td></tr>'}</tbody>
    <tfoot>
      <tr>
        <td colspan="3">TOTAL GERAL</td>
        <td class="num">${totalPecasCostura.toLocaleString('pt-BR')}</td>
        <td class="num">${totalPecasDobra.toLocaleString('pt-BR')}</td>
        <td class="num">R$ ${totalValorGeral.toFixed(2)}</td>
      </tr>
    </tfoot>
  </table>

  <h2>2. Pedidos de Material & Despachos</h2>
  <table>
    <thead>
      <tr>
        <th>Data</th>
        <th>Solicitante</th>
        <th>Bairro</th>
        <th>Material</th>
        <th class="num">Qtd</th>
        <th>Status</th>
      </tr>
    </thead>
    <tbody>${pedidosRowsHtml || '<tr><td colspan="6">Nenhum pedido encontrado</td></tr>'}</tbody>
  </table>

  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=980,height=720');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
  }
}
