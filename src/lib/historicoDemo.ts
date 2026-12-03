// Histórico preditivo FICTÍCIO da demonstração: anos de relatórios inventados (vibração, termografia, análise de óleo
// e ultrassom) dos mesmos equipamentos da pasta da demonstração. Mostra a ideia do histórico unificado por TAG sem
// tocar no site real do Histórico Preditivo nem nos dados dele.
import { AREAS, perfilDe, rng, tagDe } from './demoPasta'
import { tipoPorNome, type Tecnica } from './saude'

export interface RegistroDemo {
  unidade: string
  area: string
  tag: string
  equipamento: string
  tecnica: Tecnica
  /** AAAA-MM-DD */
  data: string
  /** 1 normal, 2 pré-alerta, 3 alerta, 4 alarme */
  cond: 1 | 2 | 3 | 4
  diagnostico: string
  recomendacao: string
  situacao: 'Aberta' | 'Em acompanhamento' | 'Corrigida'
  reincidente: boolean
  criticidade: 'A' | 'B' | 'C'
  relatorio: string
}

export const NOME_TECNICA_HIST: Record<Tecnica, string> = {
  vibracao: 'Vibração',
  termografia: 'Termografia',
  oleo: 'Análise de óleo',
  ultrassom: 'Ultrassom',
  eletrica: 'Elétrica',
}
const SIGLA_TEC: Record<Tecnica, string> = { vibracao: 'V', termografia: 'T', oleo: 'O', ultrassom: 'U', eletrica: 'E' }

const DIAG: Record<Tecnica, string[]> = {
  vibracao: ['Desalinhamento entre motor e carga', 'Desbalanceamento do rotor', 'Defeito na pista externa do rolamento (BPFO)', 'Folga mecânica na base', 'Lubrificação deficiente do mancal'],
  termografia: ['Aquecimento na conexão do borne', 'Mancal com temperatura acima da referência', 'Desequilíbrio térmico entre fases', 'Isolamento térmico danificado'],
  oleo: ['Contaminação por água acima do limite', 'Partículas de desgaste ferroso em alta', 'Viscosidade fora da faixa', 'Oxidação do óleo'],
  ultrassom: ['Falta de lubrificação no rolamento', 'Vazamento de ar comprimido', 'Cavitação na sucção', 'Arco elétrico no painel'],
  eletrica: ['Barra do rotor com indício de trinca', 'Desequilíbrio de corrente'],
}
const REC: Record<Tecnica, string[]> = {
  vibracao: ['Realizar alinhamento a laser na próxima parada', 'Balancear o rotor em campo', 'Programar troca do rolamento', 'Reapertar a base e conferir calços', 'Relubrificar e acompanhar a tendência'],
  termografia: ['Reapertar e limpar a conexão', 'Verificar lubrificação e folgas do mancal', 'Medir correntes e conferir cargas por fase', 'Refazer o isolamento'],
  oleo: ['Trocar o óleo e verificar vedações', 'Investigar a origem do desgaste; nova coleta em 30 dias', 'Trocar o óleo pelo especificado', 'Programar troca do óleo'],
  ultrassom: ['Relubrificar com a quantidade calculada', 'Corrigir o vazamento', 'Verificar NPSH e a válvula de sucção', 'Inspecionar o painel com o equipamento desligado'],
  eletrica: ['Programar ensaio de barras na parada', 'Conferir conexões e cargas'],
}

/** Técnicas que fazem sentido para o tipo do equipamento (vibração sempre). */
function tecnicasDe(nome: string): Tecnica[] {
  const t = tipoPorNome(nome)
  const l: Tecnica[] = ['vibracao']
  if (['motor', 'bomba', 'compressor', 'ventilador'].includes(t)) l.push('termografia')
  if (['redutor', 'compressor', 'moinho'].includes(t)) l.push('oleo')
  if (['bomba', 'compressor', 'motor'].includes(t)) l.push('ultrassom')
  return l
}

let cache: { chave: string; regs: RegistroDemo[] } | undefined

/** Registros de jan/2022 até hoje (AAAA-MM-DD), mesmos TAGs da demonstração. */
export function historicoDemo(hoje: string): RegistroDemo[] {
  if (cache?.chave === hoje) return cache.regs
  const [ah, mh] = hoje.split('-').map(Number)
  const regs: RegistroDemo[] = []
  for (const [unidade, areas] of Object.entries(AREAS)) {
    areas.forEach((area, ai) =>
      area.equipamentos.forEach((nome, i) => {
        const tag = tagDe(area.sigla, i)
        const r = rng(tag.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7) | 0)
        const atual = Number(perfilDe(unidade, ai, i).at(-1)) || 1
        const crit = (['A', 'B', 'C'] as const)[i % 3]
        for (const tec of tecnicasDe(nome)) {
          // uma coleta a cada 2–4 meses por técnica; a mais recente acompanha a condição atual da demonstração
          let a = 2022
          let m = 1 + Math.floor(r() * 3)
          let anterior: number | undefined
          while (a < ah || (a === ah && m <= mh)) {
            const ultima = (() => {
              const pm = m + 2
              return pm > 12 ? a + 1 > ah || (a + 1 === ah && pm - 12 > mh) : a > ah || (a === ah && pm > mh)
            })()
            const sorteio = r()
            const cond = (ultima && tec === 'vibracao' && atual <= 4 ? atual : sorteio < 0.72 ? 1 : sorteio < 0.86 ? 2 : sorteio < 0.95 ? 3 : 4) as 1 | 2 | 3 | 4
            const dia = 5 + Math.floor(r() * 20)
            const data = `${a}-${String(m).padStart(2, '0')}-${String(dia).padStart(2, '0')}`
            if ((cond > 1 || r() < 0.18) && data <= hoje) {
              const k = Math.floor(r() * DIAG[tec].length)
              const idade = (ah - a) * 12 + (mh - m)
              regs.push({
                unidade,
                area: area.titulo,
                tag,
                equipamento: nome.charAt(0) + nome.slice(1).toLowerCase(),
                tecnica: tec,
                data,
                cond,
                diagnostico: cond === 1 ? 'Sem anomalia; equipamento dentro da referência' : DIAG[tec][k],
                recomendacao: cond === 1 ? 'Manter a rota' : REC[tec][k],
                situacao: cond === 1 || idade > 8 ? 'Corrigida' : idade > 3 ? 'Em acompanhamento' : 'Aberta',
                reincidente: cond > 1 && anterior !== undefined && anterior > 1,
                criticidade: crit,
                relatorio: `${area.sigla}-446${SIGLA_TEC[tec]}${String(a).slice(2)}${String(m).padStart(2, '0')}${String(1 + ((ai + i) % 4)).padStart(2, '0')} (${area.titulo.toUpperCase()}).pdf`,
              })
            }
            anterior = cond
            m += 2 + Math.floor(r() * 3)
            if (m > 12) {
              m -= 12
              a++
            }
          }
        }
      }),
    )
  }
  regs.sort((x, y) => y.data.localeCompare(x.data))
  cache = { chave: hoje, regs }
  return regs
}

const sem = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

export interface FiltroHist {
  texto?: string
  unidade?: string
  ano?: string
  tecnica?: Tecnica | ''
  situacao?: string
  /** só condições 2 a 4 */
  soAnomalias?: boolean
}
/** Filtra: todas as palavras do texto têm de aparecer (TAG, equipamento, área, diagnóstico ou relatório). */
export function filtrarHistorico(regs: RegistroDemo[], f: FiltroHist) {
  const palavras = sem(f.texto ?? '').split(/\s+/).filter(Boolean)
  return regs.filter(
    (r) =>
      (!f.unidade || r.unidade === f.unidade) &&
      (!f.ano || r.data.startsWith(f.ano)) &&
      (!f.tecnica || r.tecnica === f.tecnica) &&
      (!f.situacao || r.situacao === f.situacao) &&
      (!f.soAnomalias || r.cond > 1) &&
      palavras.every((p) => sem(`${r.tag} ${r.equipamento} ${r.area} ${r.unidade} ${r.diagnostico} ${r.relatorio}`).includes(p)),
  )
}
