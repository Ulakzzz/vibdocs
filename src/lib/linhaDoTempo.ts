// Linha do tempo do equipamento: um ponto por mês com rascunho que tem a TAG (condição, GUT principal,
// modo de falha, código do relatório). Só contas (a leitura dos rascunhos fica em rascunho.ts).
import { calcularGut, gutPrincipal } from './gut'
import type { CriteriosGut } from './gutCriterios'
import type { Relatorio, StatusRelatorio } from './relatorio'

export interface PontoTempo {
  mesRef: string
  codigo: string
  status: StatusRelatorio
  condicao: string
  gut?: number
  modo?: string
  rel: Relatorio
}

export function pontosDoEquipamento(rels: Relatorio[], tag: string, criterios?: CriteriosGut): PontoTempo[] {
  const porMes = new Map<string, Relatorio>()
  for (const r of rels) {
    if (!r || !Array.isArray(r.equipamentos) || !r.mesReferencia) continue // ilegível ou sem forma de relatório
    if (!r.equipamentos.some((e) => e?.local === tag)) continue
    const atual = porMes.get(r.mesReferencia)
    if (!atual || (r.atualizadoEm ?? '') > (atual.atualizadoEm ?? '')) porMes.set(r.mesReferencia, r)
  }
  return [...porMes.values()]
    .sort((a, b) => a.mesReferencia.localeCompare(b.mesReferencia))
    .map((r) => {
      const e = r.equipamentos.find((x) => x?.local === tag)!
      const a = r.anomalias?.[tag]
      const g = a && Array.isArray(a.eixos) ? gutPrincipal(a, criterios) : undefined
      return {
        mesRef: r.mesReferencia,
        codigo: r.codigo ?? '',
        status: r.status ?? 'rascunho',
        condicao: e.condicao ?? '',
        ...(g?.modo ? { gut: calcularGut(g, criterios).valor, modo: g.modo } : {}),
        rel: r,
      }
    })
}
