// Última coleta do banco Omnitrend → data da medição no relatório (partes puras, testáveis fora do navegador).
import { anomaliaDe, type Relatorio } from '../relatorio'
import type { Vinculos } from './vinculos'

/** TAGs vinculadas agrupadas pelo banco (cada banco é aberto uma vez só). TAG sem vínculo fica de fora. */
export function agruparPorBanco(tags: string[], v: Vinculos): Map<string, { tag: string; no: number }[]> {
  const out = new Map<string, { tag: string; no: number }[]>()
  for (const tag of tags) {
    const x = v[tag]
    if (!x) continue
    out.set(x.banco, [...(out.get(x.banco) ?? []), { tag, no: x.no }])
  }
  return out
}

export const dataBR = (d: Date) => d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })

/** Preenche só as datas de medição vazias e marca como vindas do banco. */
export function aplicarColetas(r: Relatorio, datas: Record<string, Date>): { relatorio: Relatorio; preenchidas: number } {
  const anomalias = { ...r.anomalias }
  let preenchidas = 0
  // relatório de um mês passado: a última coleta do banco pode ser posterior; só vale até o fim do mês do relatório
  const [ano, mes] = (r.mesReferencia ?? '').split('-').map(Number)
  const limite = ano && mes ? new Date(ano, mes, 1).getTime() : Infinity
  for (const e of r.equipamentos) {
    const d = datas[e.local]
    if (!d || d.getTime() >= limite) continue
    const a = anomaliaDe(r, e)
    if (a.dataMedicao.trim()) continue
    anomalias[e.local] = { ...a, dataMedicao: dataBR(d), dataMedicaoAuto: true }
    preenchidas++
  }
  return { relatorio: preenchidas ? { ...r, anomalias } : r, preenchidas }
}
