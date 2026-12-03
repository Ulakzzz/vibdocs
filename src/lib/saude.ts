// Saúde dos ativos: um índice de 0 a 100 por equipamento e por usina, juntando várias técnicas preditivas.
// Cada técnica dá a condição do equipamento no mês (1 Normal, 2 Pré-alerta, 3 Alerta, 4 Alarme), que vira nota
// (1→100, 2→70, 3→40, 4→10). O tipo do equipamento define o peso de cada técnica; técnica sem medição sai da conta
// e os pesos das outras se redistribuem. A usina é a média dos equipamentos ponderada pela criticidade SAP.
// Vibração vem das planilhas de controle; as outras técnicas, de VibDocs/saude/{usina}/{AAAA-MM}.json.
// Critérios (tipos, pesos, faixas e tipo/criticidade de cada TAG) em VibDocs/config/saude-criterios.json.
import { CRITICIDADE, type Criticidade } from './gut'
import { gravarTexto, lerTexto, PASTA_VIBDOCS, subpasta } from './pasta'

export const TECNICAS = [
  { id: 'vibracao', nome: 'Vibração', curto: 'VIB' },
  { id: 'termografia', nome: 'Termografia', curto: 'TER' },
  { id: 'oleo', nome: 'Análise de óleo', curto: 'ÓLEO' },
  { id: 'ultrassom', nome: 'Ultrassom', curto: 'US' },
  { id: 'eletrica', nome: 'Análise elétrica de motores', curto: 'MCA' },
] as const
export type Tecnica = (typeof TECNICAS)[number]['id']
export type Cond = 1 | 2 | 3 | 4
export const NOTA_CONDICAO: Record<Cond, number> = { 1: 100, 2: 70, 3: 40, 4: 10 }
export const NOME_COND: Record<Cond, string> = { 1: 'Normal', 2: 'Pré-alerta', 3: 'Alerta', 4: 'Alarme' }

export interface TipoEquip {
  id: string
  nome: string
  /** peso de cada técnica (qualquer escala; a conta normaliza). Técnica ausente ou 0 não entra para esse tipo. */
  pesos: Partial<Record<Tecnica, number>>
}
export interface Faixas {
  bom: number // a partir deste índice: Bom
  atencao: number // a partir deste: Atenção; abaixo: Crítico
}
export interface CriteriosSaude {
  tipos: TipoEquip[]
  faixas: Faixas
  /** tipo e criticidade por TAG (sem tipo: deduzido do nome; sem criticidade: A) */
  equipamentos: Record<string, { tipo?: string; criticidade?: Criticidade }>
}

export const CRITERIOS_PADRAO: CriteriosSaude = {
  faixas: { bom: 85, atencao: 60 },
  equipamentos: {},
  tipos: [
    { id: 'motor', nome: 'Motor elétrico', pesos: { vibracao: 40, termografia: 20, eletrica: 30, ultrassom: 10 } },
    { id: 'bomba', nome: 'Bomba', pesos: { vibracao: 45, termografia: 15, oleo: 20, ultrassom: 20 } },
    { id: 'redutor', nome: 'Redutor / caixa de engrenagens', pesos: { vibracao: 40, oleo: 35, termografia: 15, ultrassom: 10 } },
    { id: 'ventilador', nome: 'Ventilador / exaustor', pesos: { vibracao: 60, termografia: 15, ultrassom: 15, oleo: 10 } },
    { id: 'compressor', nome: 'Compressor', pesos: { vibracao: 35, oleo: 30, termografia: 20, ultrassom: 15 } },
    { id: 'peneira', nome: 'Peneira vibratória', pesos: { vibracao: 60, oleo: 20, termografia: 20 } },
    { id: 'transportador', nome: 'Transportador de correia', pesos: { vibracao: 40, termografia: 30, ultrassom: 30 } },
    { id: 'moinho', nome: 'Moinho', pesos: { vibracao: 35, oleo: 35, termografia: 20, ultrassom: 10 } },
    { id: 'outro', nome: 'Outros', pesos: { vibracao: 50, termografia: 20, oleo: 15, ultrassom: 15 } },
  ],
}

/** Critérios salvos completados com o padrão (arquivo antigo ou parcial não quebra a conta). */
export function criteriosCompletos(c?: Partial<CriteriosSaude>): CriteriosSaude {
  const num = (v: unknown, padrao: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : padrao)
  let bom = num(c?.faixas?.bom, CRITERIOS_PADRAO.faixas.bom)
  let atencao = num(c?.faixas?.atencao, CRITERIOS_PADRAO.faixas.atencao)
  if (atencao > bom) [bom, atencao] = [atencao, bom]
  const tipos = Array.isArray(c?.tipos) && c.tipos.length ? c.tipos : CRITERIOS_PADRAO.tipos
  return {
    faixas: { bom, atencao },
    equipamentos: c?.equipamentos && typeof c.equipamentos === 'object' ? c.equipamentos : {},
    tipos: tipos.map((t) => ({
      ...t,
      pesos: Object.fromEntries(Object.entries(t.pesos ?? {}).map(([k, v]) => [k, Math.max(0, Number(v) || 0)])),
    })),
  }
}

/** Condição da planilha ('1'…'4') como Cond; outros códigos (manutenção, reserva, X…) não são medição de saúde. */
export function condicao(c: unknown): Cond | undefined {
  const n = typeof c === 'number' ? c : typeof c === 'string' && /^[1-4]$/.test(c.trim()) ? Number(c.trim()) : NaN
  return n === 1 || n === 2 || n === 3 || n === 4 ? n : undefined
}

const sem = (s: string) => s.toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')

/** Tipo deduzido do nome/descrição do equipamento (quando a TAG ainda não tem tipo no cadastro). */
export function tipoPorNome(texto: string): string {
  const t = sem(texto).replace(/^VIB[_ ]/, '').replace(/_/g, ' ').trim()
  if (/^MOTOR/.test(t)) return 'motor' // "Motor do exaustor" é motor, não exaustor
  if (/REDUT|ENGREN|CAIXA DE/.test(t)) return 'redutor'
  if (/BOMB/.test(t)) return 'bomba'
  if (/VENTIL|EXAUST|SOPRADOR/.test(t)) return 'ventilador'
  if (/COMPRESS/.test(t)) return 'compressor'
  if (/PENEIR/.test(t)) return 'peneira'
  if (/MOINH/.test(t)) return 'moinho'
  if (/(^|[^A-Z])TC([^A-Z]|$)|TRANSPORT|CORREIA|ROLO/.test(t)) return 'transportador'
  if (/MOTOR/.test(t)) return 'motor'
  return 'outro'
}

export type Medidas = Partial<Record<Tecnica, Cond>>

/** Índice de um equipamento (0–100, uma casa) com as técnicas medidas. Sem tipo: pesos iguais. */
export function indiceEquipamento(medidas: Medidas, tipo?: TipoEquip): { indice?: number; usadas: Tecnica[] } {
  let soma = 0
  let pesos = 0
  const usadas: Tecnica[] = []
  for (const { id } of TECNICAS) {
    const c = medidas[id]
    if (!c) continue
    const p = tipo ? (tipo.pesos[id] ?? 0) : 1
    if (!(p > 0)) continue
    soma += p * NOTA_CONDICAO[c]
    pesos += p
    usadas.push(id)
  }
  return { indice: pesos ? Math.round((soma / pesos) * 10) / 10 : undefined, usadas }
}

export type Faixa = 'bom' | 'atencao' | 'critico'
export const NOME_FAIXA: Record<Faixa, string> = { bom: 'Bom', atencao: 'Atenção', critico: 'Crítico' }

export function faixa(indice: number, f: Faixas = CRITERIOS_PADRAO.faixas): Faixa {
  return indice >= f.bom ? 'bom' : indice >= f.atencao ? 'atencao' : 'critico'
}

/** Índice da usina: média dos equipamentos com índice, ponderada pela criticidade (P 1,2 · A 1 · B 0,9 · C/X 0,8). */
export function indiceUsina(itens: { indice?: number; criticidade?: Criticidade }[]): number | undefined {
  let soma = 0
  let pesos = 0
  for (const it of itens) {
    if (it.indice === undefined) continue
    const p = CRITICIDADE[it.criticidade ?? 'A'] ?? 1
    soma += p * it.indice
    pesos += p
  }
  return pesos ? Math.round((soma / pesos) * 10) / 10 : undefined
}

// ---------- resultados das técnicas por mês ----------

export interface Resultado {
  cond: Cond
  obs?: string
  data?: string // AAAA-MM-DD
  por?: string
}
/** resultados de um mês de uma usina: TAG → técnica → resultado (vibração não entra aqui: vem da planilha) */
export type RegistroSaude = Record<string, Partial<Record<Tecnica, Resultado>>>

const pastaSaude = (usina: string) => [PASTA_VIBDOCS, 'saude', usina]

export async function lerRegistro(raiz: FileSystemDirectoryHandle | undefined, usina: string, mesRef: string): Promise<RegistroSaude> {
  if (!raiz) return {}
  try {
    const t = await lerTexto(await subpasta(raiz, pastaSaude(usina)), `${mesRef}.json`)
    const v = t ? JSON.parse(t) : {}
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as RegistroSaude) : {}
  } catch {
    return {}
  }
}

export async function gravarRegistro(raiz: FileSystemDirectoryHandle, usina: string, mesRef: string, r: RegistroSaude) {
  await gravarTexto(await subpasta(raiz, pastaSaude(usina), true), `${mesRef}.json`, JSON.stringify(r, null, 1))
}

/** Grava um resultado relendo o arquivo antes (outra pessoa pode ter lançado outra TAG). undefined apaga. */
export async function lancarResultado(
  raiz: FileSystemDirectoryHandle,
  usina: string,
  mesRef: string,
  tag: string,
  tecnica: Tecnica,
  res: Resultado | undefined,
) {
  const r = await lerRegistro(raiz, usina, mesRef)
  const it = { ...(r[tag] ?? {}) }
  if (res) it[tecnica] = res
  else delete it[tecnica]
  if (Object.keys(it).length) r[tag] = it
  else delete r[tag]
  await gravarRegistro(raiz, usina, mesRef, r)
  return r
}

// ---------- visão da usina ----------

export interface EquipSaude {
  tag: string
  nome: string
  tipo: TipoEquip
  criticidade: Criticidade
  medidas: Medidas
  indice?: number
  faixa?: Faixa
  usadas: Tecnica[]
}

/**
 * Saúde de cada equipamento num mês.
 * vibracao: TAG → condição da planilha do mês (texto); registro: resultados das outras técnicas no mês;
 * anteriores: registros dos meses anteriores (mais novo primeiro) — uma técnica sem medição no mês usa a última
 * medição desses meses (rotas de óleo e termografia não são mensais).
 */
export function saudeDoMes(p: {
  equipamentos: { tag: string; nome: string }[]
  vibracao: Record<string, string | undefined>
  registro: RegistroSaude
  anteriores?: RegistroSaude[]
  criterios?: CriteriosSaude
}): EquipSaude[] {
  const c = p.criterios ?? CRITERIOS_PADRAO
  const tipos = new Map(c.tipos.map((t) => [t.id, t]))
  const outro = tipos.get('outro') ?? c.tipos.at(-1) ?? CRITERIOS_PADRAO.tipos.at(-1)!
  return p.equipamentos.map(({ tag, nome }) => {
    const cad = c.equipamentos[tag] ?? {}
    const tipo = tipos.get(cad.tipo ?? '') ?? tipos.get(tipoPorNome(`${nome} ${tag}`)) ?? outro
    const medidas: Medidas = {}
    const v = condicao(p.vibracao[tag])
    if (v) medidas.vibracao = v
    for (const { id } of TECNICAS) {
      if (id === 'vibracao') continue
      const r = [p.registro, ...(p.anteriores ?? [])].map((reg) => reg?.[tag]?.[id]).find((x) => x && condicao(x.cond))
      if (r) medidas[id] = condicao(r.cond)
    }
    const { indice, usadas } = indiceEquipamento(medidas, tipo)
    return {
      tag,
      nome,
      tipo,
      criticidade: cad.criticidade ?? 'A',
      medidas,
      indice,
      faixa: indice === undefined ? undefined : faixa(indice, c.faixas),
      usadas,
    }
  })
}

/** Condição de vibração de cada TAG no mês: a do mês ou, se não foi medida, a última dos 3 meses anteriores. */
export function vibracaoNoMes(historico: Record<string, Record<string, string>>, mesRef: string, meses: string[]): Record<string, string | undefined> {
  // janela de calendário: o mês e os 3 anteriores (um mês sem planilha não estica a janela para trás)
  const [a, mm] = mesRef.split('-').map(Number)
  const d = new Date(a, mm - 1 - 3, 1)
  const desde = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  const anteriores = meses.filter((m) => m <= mesRef && m >= desde).sort().reverse()
  const out: Record<string, string | undefined> = {}
  for (const [tag, porMes] of Object.entries(historico)) out[tag] = anteriores.map((m) => porMes[m]).find((x) => condicao(x))
  return out
}
