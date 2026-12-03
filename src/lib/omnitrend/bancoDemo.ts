// Gera o banco Omnitrend FICTÍCIO de uma área da demonstração: árvore área › máquina › componente › pontos,
// tendência do valor global (12 meses) que acompanha a condição da planilha, limites de alarme (pré 2,8 · alerta 4,5 ·
// alarme 7,1 mm/s), espectros com 1X, 2X e as frequências do rolamento, e a cinemática (rolamento SKF 6316).
import { FORMATO_DEMO, paraB64, type ArquivoDemo } from './leitorJson'

export interface EquipDemo {
  tag: string
  nome: string
  /** condição por mês (do mais antigo ao atual), mesmo tamanho de `meses` */
  condicoes: string[]
}
export interface MaquinaDemo {
  tag: string
  no: number
  caminho: string[]
}

const RPM = 1780
const LIMITES = { pre: 2.8, alerta: 4.5, alarme: 7.1 }
const FATORES = { outerFF: 3.58, innerFF: 5.42, spinFF: 2.37, cageFF: 0.4 }
const PONTOS: [string, number][] = [
  ['1H', 1],
  ['1V', 0.8],
  ['2H', 0.9],
]

function rng(semente: number) {
  let a = semente | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
/** Velocidade global (mm/s) típica de cada condição, dentro das faixas dos limites. */
const NIVEL: Record<string, number> = { '1': 1.7, '2': 3.6, '3': 5.6, '4': 8.4 }

const blobGlobal = (v: number) => {
  const b = new Uint8Array(12)
  const dv = new DataView(b.buffer)
  dv.setFloat32(0, v, true)
  dv.setFloat32(4, v * 0.6, true)
  dv.setFloat32(8, v * 1.3, true)
  return { b64: paraB64(b) }
}
function blobEspectro(v: number, cond: number, r: () => number) {
  const n = 1600
  const passo = 0.5 // Hz → até 800 Hz
  const f1 = RPM / 60
  const a = new Float64Array(n)
  for (let i = 0; i < n; i++) a[i] = 0.015 + r() * 0.02
  const pico = (hz: number, amp: number) => {
    const c = hz / passo
    for (let k = Math.floor(c) - 3; k <= Math.ceil(c) + 3; k++) if (k > 0 && k < n) a[k] += amp * Math.exp(-((k - c) ** 2) / 1.5)
  }
  pico(f1, v * 0.55)
  pico(2 * f1, v * (cond >= 3 ? 0.45 : 0.12))
  pico(3 * f1, v * 0.06)
  const bpfo = FATORES.outerFF * f1
  for (let h = 1; h <= 4; h++) pico(h * bpfo, v * (cond >= 3 ? 0.32 / h : cond === 2 ? 0.08 / h : 0.015))
  pico(120, 0.08) // elétrico
  const max = Math.max(...a)
  const escala = max / 30000
  const b = new Uint8Array(16 + n * 2)
  const dv = new DataView(b.buffer)
  dv.setInt32(0, n, true)
  dv.setInt32(4, 0, true)
  dv.setFloat32(8, passo, true)
  dv.setFloat32(12, escala, true)
  for (let i = 0; i < n; i++) dv.setInt16(16 + i * 2, Math.round(a[i] / escala), true)
  return { b64: paraB64(b) }
}

/** Monta as tabelas do banco da área. `meses` = AAAA-MM do mais antigo ao atual; `hoje` = AAAA-MM-DD. */
export function gerarBancoDemo(area: { sigla: string; titulo: string }, equips: EquipDemo[], meses: string[], hoje: string): { arquivo: string; maquinas: MaquinaDemo[] } {
  const r = rng(area.sigla.charCodeAt(0) * 7919 + area.sigla.charCodeAt(1) * 31 + area.sigla.charCodeAt(2))
  const T: Record<string, Record<string, unknown>[]> = {
    T_TreeInfo: [],
    T_JobInfo: [],
    T_MeasValue: [],
    T_AlarmInfo: [],
    T_MachineInfo: [],
    T_MeasType: [{ Meas_ID: 1, Quantity: 1 }],
    T_MeasSetup: [
      { Setup_ID: 1, Name: 'Velocidade global 10-1000 Hz' },
      { Setup_ID: 2, Name: 'Espectro de velocidade' },
    ],
    T_mnTreeMo: [],
    T_mnMoBearing: [],
    T_BearInfo: [{ Bearing_ID: 1, Name: '6316', manufacturer: 'SKF', useFactors: 1, ...FATORES }],
    T_mnMoFreqset: [],
    T_FreqSet: [],
    T_Frequency: [],
  }
  let id = 1
  let dado = 1
  const no = (pai: number, nome: string, tipo: number) => {
    const n = id++
    T.T_TreeInfo.push({ Node_ID: n, Ref_parent: pai, Name: nome, TREENODETYPE: tipo })
    return n
  }
  const raizArea = no(0, area.titulo, 0)
  const maquinas: MaquinaDemo[] = []
  const unix = (d: string) => Math.floor(new Date(`${d}T10:00:00`).getTime() / 1000)

  equips.forEach((e, ei) => {
    const maq = no(raizArea, e.nome, 1)
    maquinas.push({ tag: e.tag, no: maq, caminho: [area.titulo, e.nome] })
    const comp = no(maq, 'MT', 2)
    T.T_MachineInfo.push({ Machine_ID: comp, Speed: RPM, Power: [37, 75, 110, 160][ei % 4] })
    T.T_mnTreeMo.push({ treeInfo_ID: comp, mo_ID: comp })
    T.T_mnMoBearing.push({ MO_ID: comp, Bearing_ID: 1 })
    for (const [pn, fator] of PONTOS) {
      const ponto = no(comp, pn, 3)
      const global = no(ponto, 'Velocidade global', 5)
      T.T_JobInfo.push({ Job_ID: global, Ref_Meas_ID: 1, Ref_Settings: 1 })
      T.T_AlarmInfo.push({ Ref_Job: global, ALARM_VALUE_OS1: LIMITES.alarme, WARN_VALUE: LIMITES.alerta, USE_PREWARN: 1, PRE_WARN_VALUE: LIMITES.pre })
      const comEspectro = pn !== '1V'
      const espectro = comEspectro ? no(global, 'Espectro', 7) : 0
      if (comEspectro) T.T_JobInfo.push({ Job_ID: espectro, Ref_Meas_ID: 1, Ref_Settings: 2 })
      meses.forEach((m, mi) => {
        const c = e.condicoes[mi]
        if (!NIVEL[c]) return // reserva / reprogramado: sem coleta no mês
        for (const dia of ['08', '22']) {
          const data = `${m}-${dia}`
          if (data > hoje) continue
          const v = NIVEL[c] * fator * (0.88 + r() * 0.24)
          const t = unix(data)
          T.T_MeasValue.push({ Data_ID: dado++, Ref_MeasJob: global, MeasTime: t, BlobValues: blobGlobal(v) })
          // espectros só nos três últimos meses (é o que a tela mostra)
          if (comEspectro && mi >= meses.length - 3 && dia === '22') T.T_MeasValue.push({ Data_ID: dado++, Ref_MeasJob: espectro, MeasTime: t, BlobValues: blobEspectro(v, Number(c), r) })
        }
      })
    }
  })
  const arquivo: ArquivoDemo = { formato: FORMATO_DEMO, tabelas: T }
  return { arquivo: JSON.stringify(arquivo), maquinas }
}
