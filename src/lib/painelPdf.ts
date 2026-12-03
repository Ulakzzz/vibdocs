// Painel do mês em PDF (uma página, para ler no celular): status das áreas, condição dos equipamentos e os
// equipamentos em alerta/alarme com a recomendação. Gravado em VibDocs/paineis/{Unidade}/{AAAA}-{MM}.pdf
// sempre que um relatório da unidade é emitido, e pelo botão "PDF do painel" na página da unidade.
import { CONDICOES } from './condicao'
import { siglaArea, type LinhaControle } from './controle'
import { mesCurto } from './historico'
import { condicoesDoMes, resumoAreas, totais, type RelsDoMes } from './painelUsina'
import { gravarBlob, PASTA_VIBDOCS, subpasta } from './pasta'
import { relatoriosDoMes } from './rascunho'
import { juntar, STATUS_RELATORIO, type Relatorio } from './relatorio'
import { clienteDe } from './clientes'

export interface Critico {
  tag: string
  descricao: string
  area: string
  cond: '3' | '4'
  recomendacao?: string
}
export interface DadosPainel {
  usina: string
  cliente: string
  mesRef: string
  areas: ReturnType<typeof resumoAreas>
  totais: ReturnType<typeof totais>
  cond: ReturnType<typeof condicoesDoMes>
  criticos: Critico[]
}

/** Junta os números do painel. `atual` substitui o relatório da mesma área (ainda não salvo na pasta). */
export function montarDadosPainel(usina: string, mesRef: string, linhas: LinhaControle[], rels: RelsDoMes, atual?: Relatorio): DadosPainel {
  const r2: RelsDoMes = { ...rels }
  if (atual && atual.usina === usina && atual.mesReferencia === mesRef && !atual.avulso) r2[atual.sigla] = atual
  const areas = resumoAreas(linhas, r2)
  const criticos: Critico[] = []
  for (const [s, r] of Object.entries(r2)) {
    if (!r || r === 'erro') continue
    for (const e of r.equipamentos)
      if (e.condicao === '3' || e.condicao === '4')
        criticos.push({ tag: e.local, descricao: e.descricao, area: r.areaTitulo || s, cond: e.condicao, recomendacao: (r.anomalias[e.local]?.eixos ?? []).map((x) => juntar(x.recomendacaoPadrao, x.recomendacaoTecnico)).filter(Boolean).join(' ') || undefined })
  }
  criticos.sort((a, b) => b.cond.localeCompare(a.cond) || a.tag.localeCompare(b.tag))
  return { usina, cliente: clienteDe(usina), mesRef, areas, totais: totais(areas), cond: condicoesDoMes(linhas, r2), criticos }
}

const hex = (h: string): [number, number, number] => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]

/** Gera o PDF (A4 retrato, margens largas e letra grande: cabe na tela do celular com zoom de largura). */
export async function gerarPainelPdf(d: DadosPainel): Promise<Blob> {
  const { jsPDF } = await import('jspdf')
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' })
  const L = 14
  const W = 210 - 2 * L
  let y = 16
  pdf.setFont('helvetica', 'bold').setFontSize(20).text(`${d.usina} · ${mesCurto(d.mesRef)}`, L, y)
  y += 6
  pdf.setFont('helvetica', 'normal').setFontSize(10).setTextColor(110).text(`${d.cliente} · painel do mês gerado pelo VibDocs em ${new Date().toLocaleString('pt-BR')}`, L, y)
  pdf.setTextColor(0)
  y += 8

  // números
  const caixas: [string, string][] = [
    ['Relatórios emitidos', `${d.areas.filter((a) => a.status === 'emitido').length} de ${d.totais.total}`],
    ['Áreas sem relatório', String(d.totais.faltando)],
    ['Anomalias', String(d.totais.anomalias)],
    ['Em alarme', String(d.totais.alarme)],
  ]
  const cw = (W - 9) / 4
  caixas.forEach(([rot, val], i) => {
    const x = L + i * (cw + 3)
    pdf.setDrawColor(220).setFillColor(247, 247, 245).roundedRect(x, y, cw, 20, 2, 2, 'FD')
    pdf.setFontSize(8).setTextColor(110).text(rot, x + 3, y + 6)
    pdf.setFont('helvetica', 'bold').setFontSize(16).setTextColor(0).text(val, x + 3, y + 15)
    pdf.setFont('helvetica', 'normal')
  })
  y += 27

  // barra de condição
  pdf.setFont('helvetica', 'bold').setFontSize(11).text('Condição dos equipamentos', L, y)
  y += 3
  const fatias: [string, number, string][] = [
    ['Normal', d.cond.normal, CONDICOES['1'].cor],
    ['Pré-alerta', d.cond.pre, CONDICOES['2'].cor],
    ['Alerta', d.cond.alerta, CONDICOES['3'].cor],
    ['Alarme', d.cond.alarme, CONDICOES['4'].cor],
    ['Outras', d.cond.outras, '#9ca3af'],
  ]
  const total = Math.max(1, fatias.reduce((n, f) => n + f[1], 0))
  let x = L
  for (const [, n, cor] of fatias) {
    const w = (n / total) * W
    if (w > 0) pdf.setFillColor(...hex(cor)).rect(x, y, w, 6, 'F')
    x += w
  }
  y += 10
  pdf.setFont('helvetica', 'normal').setFontSize(9)
  x = L
  for (const [nome, n, cor] of fatias) {
    pdf.setFillColor(...hex(cor)).rect(x, y - 2.6, 3, 3, 'F')
    const t = `${nome} ${n}`
    pdf.text(t, x + 4.5, y)
    x += pdf.getTextWidth(t) + 10
  }
  y += 8

  // áreas
  pdf.setFont('helvetica', 'bold').setFontSize(11).text('Áreas', L, y)
  y += 5
  pdf.setFontSize(8.5).setTextColor(110)
  pdf.text('Área', L, y)
  pdf.text('Status', L + 88, y)
  pdf.text('Equip.', L + 130, y, { align: 'right' })
  pdf.text('Anomalias', L + 152, y, { align: 'right' })
  pdf.text('Alarme', L + W, y, { align: 'right' })
  pdf.setTextColor(0).setFont('helvetica', 'normal').setFontSize(9.5)
  y += 2
  for (const a of d.areas) {
    if (y > 270) break
    pdf.setDrawColor(230).line(L, y, L + W, y)
    y += 5
    pdf.text(`${a.sigla}${a.titulo !== a.sigla ? ` · ${a.titulo}` : ''}`.slice(0, 48), L, y)
    const st = a.status === 'falta' ? 'Falta' : a.status === 'erro' ? 'Erro ao ler' : STATUS_RELATORIO[a.status].nome
    pdf.text(st, L + 88, y)
    pdf.text(String(a.equipamentos), L + 130, y, { align: 'right' })
    pdf.text(String(a.anomalias), L + 152, y, { align: 'right' })
    pdf.text(String(a.alarme), L + W, y, { align: 'right' })
    y += 1.5
  }
  y += 7

  // críticos
  if (y < 262) {
    pdf.setFont('helvetica', 'bold').setFontSize(11).text(`Em alerta ou alarme (${d.criticos.length})`, L, y)
    y += 5
    pdf.setFont('helvetica', 'normal').setFontSize(9)
    if (!d.criticos.length) pdf.setTextColor(110).text('Nenhum equipamento em alerta ou alarme neste mês.', L, y).setTextColor(0)
    let mostrados = 0
    for (const c of d.criticos) {
      const rec = c.recomendacao ? pdf.splitTextToSize(`Recomendação: ${c.recomendacao}`, W - 8).slice(0, 2) : []
      if (y + 5 + rec.length * 4 > 284) break
      pdf.setFillColor(...hex(CONDICOES[c.cond].cor)).rect(L, y - 3, 4, 4, 'F')
      pdf.setFont('helvetica', 'bold').text(`${c.tag}`, L + 6, y)
      pdf.setFont('helvetica', 'normal').text(`${c.descricao} · ${c.area}`.slice(0, 70), L + 6 + pdf.getTextWidth(c.tag) + 3, y)
      y += 4.2
      if (rec.length) {
        pdf.setTextColor(80).text(rec, L + 6, y).setTextColor(0)
        y += rec.length * 4
      }
      y += 1.5
      mostrados++
    }
    if (mostrados < d.criticos.length) pdf.setTextColor(110).text(`… e mais ${d.criticos.length - mostrados} no VibDocs.`, L, Math.min(y + 2, 290)).setTextColor(0)
  }
  return pdf.output('blob')
}

export const caminhoPainel = (usina: string, mesRef: string) => [PASTA_VIBDOCS, 'paineis', usina, `${mesRef}.pdf`]

/** Lê os relatórios do mês, gera e grava o PDF. Devolve o caminho relativo gravado. */
export async function atualizarPainelPdf(raiz: FileSystemDirectoryHandle, usina: string, mesRef: string, linhas: LinhaControle[], atual?: Relatorio) {
  const siglas = [...new Set(linhas.map((l) => siglaArea(l.local)))]
  const rels = await relatoriosDoMes(raiz, usina, mesRef, siglas)
  const blob = await gerarPainelPdf(montarDadosPainel(usina, mesRef, linhas, rels, atual))
  const c = caminhoPainel(usina, mesRef)
  await gravarBlob(await subpasta(raiz, c.slice(0, -1), true), c.at(-1)!, blob)
  return c.join('/')
}
