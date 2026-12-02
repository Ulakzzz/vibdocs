// Herdar o relatório do mês anterior: as anomalias dos equipamentos que continuam no mês novo passam para ele
// (situações crônicas que se repetem). Data da medição, "finalizada" e reincidência começam de novo.
import type { Anomalia, Relatorio } from './relatorio'

/** "2026-01" → "2025-12" */
export function mesAnterior(mesRef: string): string {
  const [a, m] = mesRef.split('-').map(Number)
  return m === 1 ? `${a - 1}-12` : `${a}-${String(m - 1).padStart(2, '0')}`
}

/** A anomalia já tem algo escrito pelo técnico (herdar por cima perderia trabalho). */
export const temConteudo = (a?: Anomalia) =>
  !!a &&
  (a.eixos.some((x) => x.falha || x.situacaoTecnico.trim() || x.recomendacaoTecnico.trim()) ||
    !!a.observacoes?.trim() ||
    a.eixos.some((x) => !!x.gut?.modo) ||
    !!a.gut?.modo ||
    !!a.notasPR.trim() ||
    a.imagens.length > 0)

export function herdarAnomalias(novo: Relatorio, anterior: Relatorio, sobrescrever: boolean): { relatorio: Relatorio; copiadas: number; ignoradas: number } {
  const anomalias = { ...novo.anomalias }
  let copiadas = 0
  let ignoradas = 0
  for (const e of novo.equipamentos) {
    const velha = anterior.anomalias[e.local]
    if (!velha || !temConteudo(velha)) continue
    if (temConteudo(anomalias[e.local]) && !sobrescrever) {
      ignoradas++
      continue
    }
    anomalias[e.local] = {
      ...structuredClone(velha),
      dataMedicao: '',
      reincidenteDesde: '',
      finalizada: false,
    }
    copiadas++
  }
  return { relatorio: { ...novo, anomalias }, copiadas, ignoradas }
}
