// Página da usina: resumo das áreas do mês (status do relatório, anomalias, alarmes), condição dos
// equipamentos e anomalias por mês. Só contas (sem leitura de arquivos).
import { siglaArea, type LinhaControle } from './controle'
import { mesAnterior } from './herdar'
import { equipamentosAnomalia, type Relatorio, type StatusRelatorio } from './relatorio'

export type StatusArea = 'falta' | 'erro' | StatusRelatorio
export interface LinhaArea {
  sigla: string
  titulo: string
  equipamentos: number
  status: StatusArea
  anomalias: number
  alarme: number
}
/** Relatório do mês por sigla: o relatório, 'erro' (arquivo ilegível) ou ausente. */
export type RelsDoMes = Record<string, Relatorio | 'erro'>
type Sigla = (l: Pick<LinhaControle, 'local'>) => string
const porPadrao: Sigla = (l) => siglaArea(l.local)

function agrupar(linhas: LinhaControle[], sigla: Sigla) {
  const g = new Map<string, LinhaControle[]>()
  for (const l of linhas) {
    const s = sigla(l)
    g.set(s, [...(g.get(s) ?? []), l])
  }
  return [...g.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR'))
}

export function resumoAreas(linhas: LinhaControle[], rels: RelsDoMes, sigla: Sigla = porPadrao): LinhaArea[] {
  return agrupar(linhas, sigla).map(([s, ls]) => {
    const r = rels[s]
    if (!r || r === 'erro') return { sigla: s, titulo: s, equipamentos: ls.length, status: r ? 'erro' : 'falta', anomalias: 0, alarme: 0 }
    const anom = equipamentosAnomalia(r)
    return {
      sigla: s,
      titulo: r.areaTitulo?.trim() || s,
      equipamentos: ls.length,
      status: r.status ?? 'rascunho',
      anomalias: anom.length,
      alarme: anom.filter((e) => e.condicao === '4').length,
    }
  })
}

export function totais(areas: LinhaArea[]) {
  return {
    faltando: areas.filter((a) => a.status === 'falta').length,
    total: areas.length,
    anomalias: areas.reduce((n, a) => n + a.anomalias, 0),
    alarme: areas.reduce((n, a) => n + a.alarme, 0),
  }
}

/** Condição dos equipamentos no mês: a do rascunho quando a área tem rascunho, senão a da planilha ("X" não conta). */
export function condicoesDoMes(linhas: LinhaControle[], rels: RelsDoMes, sigla: Sigla = porPadrao) {
  const c = { normal: 0, pre: 0, alerta: 0, alarme: 0, outras: 0 }
  for (const [s, ls] of agrupar(linhas, sigla)) {
    const r = rels[s]
    const conds = r && r !== 'erro' ? r.equipamentos.map((e) => e.condicao) : ls.map((l) => l.condicao)
    for (const k of conds) {
      if (!k || k === 'X') continue
      if (k === '1') c.normal++
      else if (k === '2') c.pre++
      else if (k === '3') c.alerta++
      else if (k === '4') c.alarme++
      else c.outras++
    }
  }
  return c
}

/** Os n meses até mesRef (AAAA-MM), do mais antigo para o mais novo. */
export function ultimosMeses(mesRef: string, n = 6): string[] {
  const out = [mesRef]
  while (out.length < n) out.unshift(mesAnterior(out[0]))
  return out
}

/** Anomalias de um conjunto de relatórios (para o gráfico por mês). */
export const anomaliasDe = (rels: RelsDoMes) =>
  Object.values(rels).reduce((n, r) => n + (r === 'erro' ? 0 : equipamentosAnomalia(r).length), 0)
