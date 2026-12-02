// Priorização GUT (Gravidade × Urgência × Tendência) da anomalia, corrigida pela criticidade SAP do equipamento.
// Faixas, fatores e prazos seguem a planilha "GUT Vibração – nova versão" da equipe. Os critérios detalhados de
// cada nota (amplitudes, rotação, sintomas) ficam na planilha; aqui só os nomes, para não expor o documento.
import type { CriteriosGut } from './gutCriterios'
import type { Anomalia, Relatorio } from './relatorio'

export const MODOS_FALHA = [
  'Desbalanceamento',
  'Desalinhamento',
  'Rolamento',
  'Lubrificação',
  'Engrenamento',
  'Falha elétrica',
  'Rigidez estrutural',
  'Cavitação',
  'Passagem de pás',
] as const

export const CRITICIDADE = { P: 1.2, A: 1, B: 0.9, C: 0.8, X: 0.8 } as const
export type Criticidade = keyof typeof CRITICIDADE

export interface Gut {
  modo: string
  g: number // 1..5
  u: number
  t: number
  criticidade: Criticidade
}

export const DICA_NOTA = {
  g: 'Gravidade: nível da amplitude (velocidade RMS, aceleração, fator de crista ou ultrassom, conforme o modo de falha).',
  u: 'Urgência: rotação real do eixo (< 60, < 300, < 900, < 1800, ≥ 1800 RPM).',
  t: 'Tendência: evolução nos últimos 30 dias e sintomas no espectro (harmônicos, bandas, temperatura, ruído).',
}

export interface ResultadoGut {
  valor: number
  bruto: number
  prioridade: string
  prazoDias: number | null // null = monitoramento, sem data
  situacao: 'Alarme' | 'Alerta' | 'Pré-alerta'
  notaPR: boolean
}

/** Situação no padrão do app a partir do texto da planilha ("Pré alerta", "Alerta", "Alarme"). */
const situacaoDe = (s: string): ResultadoGut['situacao'] => (/alarme/i.test(s) ? 'Alarme' : /pr[ée]/i.test(s) ? 'Pré-alerta' : 'Alerta')

export function calcularGut(g: Gut, criterios?: CriteriosGut): ResultadoGut {
  const bruto = g.g * g.u * g.t
  const fator = criterios?.fatores[g.criticidade] ?? CRITICIDADE[g.criticidade] ?? 1
  const valor = Math.round(bruto * fator * 10) / 10
  // faixas da planilha importada (se houver); senão as da versão atual da planilha
  const faixa = criterios?.faixas.find((f) => valor >= f.minimo)
  if (faixa)
    return { valor, bruto, prioridade: faixa.prioridade, prazoDias: faixa.prazoDias, situacao: situacaoDe(faixa.situacao), notaPR: !/sem nota/i.test(faixa.prioridade) }
  if (valor >= 80) return { valor, bruto, prioridade: 'Muito alto (A2)', prazoDias: 7, situacao: 'Alarme', notaPR: true }
  if (valor > 59) return { valor, bruto, prioridade: 'Alto (A1)', prazoDias: 15, situacao: 'Alerta', notaPR: true }
  if (valor > 35) return { valor, bruto, prioridade: 'Médio (A1)', prazoDias: 30, situacao: 'Alerta', notaPR: true }
  if (valor > 16) return { valor, bruto, prioridade: 'Baixo (A1), sem nota PR', prazoDias: 60, situacao: 'Pré-alerta', notaPR: false }
  return { valor, bruto, prioridade: 'Sem nota PR', prazoDias: null, situacao: 'Pré-alerta', notaPR: false }
}

/** GUT no relatório em duas linhas: "GUT (Motivo)" e "(G:3) x (U:4) x (T:5) = 60" (produto G×U×T, sem o fator de criticidade).
 *  Espaços inseparáveis: cada linha nunca quebra no meio (nem na prévia nem no Word). */
export function linhasDoGut(g?: Gut): [string, string] | undefined {
  if (!g?.modo?.trim()) return undefined
  const nb = (s: string) => s.replace(/ /g, ' ')
  return [nb(`GUT (${g.modo.trim()})`), nb(`(G:${g.g}) x (U:${g.u}) x (T:${g.t}) = ${g.g * g.u * g.t}`)]
}

/** GUTs da anomalia, um por falha (parte). Rascunho antigo, com um GUT só na anomalia: ele fica com a primeira parte. */
export function gutsDe(a: Anomalia): { eixoId: string; nome: string; gut: Gut }[] {
  const porEixo = a.eixos.filter((x) => x.gut?.modo).map((x) => ({ eixoId: x.id, nome: x.nome, gut: x.gut! }))
  if (porEixo.length || !a.gut?.modo) return porEixo
  return [{ eixoId: a.eixos[0]?.id ?? '', nome: a.eixos[0]?.nome ?? '', gut: a.gut }]
}

/** O maior GUT da anomalia: define a condição, o prazo do laudo e os lembretes. */
export function gutPrincipal(a: Anomalia, criterios?: CriteriosGut): Gut | undefined {
  let melhor: { g: Gut; v: number } | undefined
  for (const { gut } of gutsDe(a)) {
    const v = calcularGut(gut, criterios).valor
    if (!melhor || v > melhor.v) melhor = { g: gut, v }
  }
  return melhor?.g
}

/** Linhas de todos os GUTs da anomalia, na ordem das partes: [["GUT (Modo)", "(G:..) x .. = .."], ...] */
export const linhasGutTodas = (a: Anomalia) => gutsDe(a).flatMap(({ gut }) => (linhasDoGut(gut) ? [linhasDoGut(gut)!] : []))

/** Conclusão desejada (prazo do laudo): data da coleta + prazo da faixa do GUT. */
export function conclusaoDesejada(r: Relatorio, a: Anomalia, criterios?: CriteriosGut): Date | undefined {
  const g = gutPrincipal(a, criterios)
  if (!g) return undefined
  const res = calcularGut(g, criterios)
  if (!res.prazoDias) return undefined
  return new Date(dataIdentificacao(r, a).getTime() + res.prazoDias * 86400000)
}

/** Prazo para enviar o relatório de um alarme, contado da data da coleta. */
export const PRAZO_ALARME_DIAS = 1

export const gutPadrao = (): Gut => ({ modo: '', g: 1, u: 1, t: 1, criticidade: 'A' })

/** Data de identificação da anomalia: a data da coleta (dd/mm/aa ou dd/mm/aaaa) ou a expedição do relatório. */
export function dataIdentificacao(r: Relatorio, a: Anomalia): Date {
  const m = a.dataMedicao.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/)
  if (m) {
    const ano = Number(m[3]) < 100 ? 2000 + Number(m[3]) : Number(m[3])
    return new Date(ano, Number(m[2]) - 1, Number(m[1]))
  }
  const [y, mo, d] = r.dataExpedicao.split('-').map(Number)
  return new Date(y, mo - 1, d)
}

/** Lembretes da anomalia (base do aviso no celular, ainda não enviados). */
export function lembretes(r: Relatorio, a: Anomalia, condicao: string, criterios?: CriteriosGut) {
  const inicio = dataIdentificacao(r, a)
  const somar = (dias: number) => new Date(inicio.getTime() + dias * 86400000)
  const out: { tipo: 'enviar' | 'reanalisar'; quando: Date; texto: string }[] = []
  // alarme: prazo máximo de 24 h desde a coleta em que foi identificado (regra do contrato)
  if (condicao === '4') out.push({ tipo: 'enviar', quando: somar(PRAZO_ALARME_DIAS), texto: 'Alarme: enviar o relatório em até 24 h da coleta' })
  const g = gutPrincipal(a, criterios)
  if (g) {
    const res = calcularGut(g, criterios)
    if (res.prazoDias) out.push({ tipo: 'reanalisar', quando: somar(res.prazoDias), texto: `Nova análise / vencimento do laudo (GUT ${res.valor.toLocaleString('pt-BR')}, ${res.prazoDias} dias)` })
  }
  return out
}
