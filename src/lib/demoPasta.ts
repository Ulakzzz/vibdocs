// Demonstração completa (?demo): monta, no armazenamento privado do navegador (OPFS), uma pasta FICTÍCIA com a mesma
// estrutura da pasta do SharePoint — planilhas de controle de 6 meses de 3 usinas, rascunhos e relatórios emitidos com
// anomalias, GUT e imagens marcadas, cadastro de equipamentos, contas, resultados das outras técnicas (saúde dos ativos)
// e colegas online. Tudo o que o site faz com a pasta real funciona aqui, e nada sai deste navegador.
// Todos os dados são inventados (TAGs DEMO-…, pessoas e números fictícios).
import * as XLSX from 'xlsx'
import { clear } from 'idb-keyval'
import { CLIENTES_PADRAO, type CadastroClientes } from './clientes'
import { gerarBancoDemo } from './omnitrend/bancoDemo'
import { comentar, resolver, responder } from './comentarios'
import { PASTA_BANCOS } from './omnitrend/cliente'
import type { Vinculos } from './omnitrend/vinculos'
import { definirConfigMemoria } from './config'
import type { LinhaControle } from './controle'
import type { Criticidade } from './gut'
import { guardarImagem } from './imagens'
import type { Marca } from './marcas'
import { gravarTexto, lerTexto, listar, PASTA_CONTROLE, PASTA_VIBDOCS, subpasta } from './pasta'
import { salvarNaPasta } from './rascunho'
import { hojeISO, novoEixo, novoId, novoRelatorio, type Anomalia, type ImagemRef, type PerfilTecnico, type Relatorio, type StatusRelatorio } from './relatorio'
import { CRITERIOS_PADRAO, tipoPorNome, type CriteriosSaude, type RegistroSaude, type Resultado, type Tecnica } from './saude'
import { TEXTOS_PADRAO } from './textos'
import { criarConta, repoPasta, type Papel, type Usuario } from './usuarios'

const VERSAO = 8
const NOME_DIR = 'vibdocs-demo'
export const SENHA_DEMO = 'demo1234'
const MESES_PASTA = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']

export const CONTAS_DEMO: { id: string; nome: string; cargo: string; papel: Papel; usinas?: string[]; pendente?: boolean }[] = [
  { id: 'demo-ana', nome: 'Ana Souza', cargo: 'Coordenadora de preditiva', papel: 'admin' },
  { id: 'demo-bruno', nome: 'Bruno Lima', cargo: 'Técnico de vibração', papel: 'tecnico' },
  { id: 'demo-carla', nome: 'Carla Mendes', cargo: 'Analista sênior (revisora)', papel: 'revisor' },
  { id: 'demo-diego', nome: 'Diego Ramos', cargo: 'Engenharia de manutenção (cliente)', papel: 'cliente', usinas: ['Barreiro', 'Jeceaba', 'Mineração'] },
  { id: 'demo-fernanda', nome: 'Fernanda Costa', cargo: 'Gerente de manutenção (outro cliente)', papel: 'cliente', usinas: ['Fábrica Sul'] },
  { id: 'demo-eduardo', nome: 'Eduardo Alves', cargo: 'Técnico de termografia', papel: 'tecnico', pendente: true },
]

export interface AreaDemo {
  sigla: string
  titulo: string
  equipamentos: string[]
}
export const AREAS: Record<string, AreaDemo[]> = {
  Barreiro: [
    { sigla: 'ACI', titulo: 'Aciaria', equipamentos: ['EXAUSTOR DESPOEIRAMENTO 1', 'MOTOR EXAUSTOR 1', 'BOMBA AGUA RESFRIAMENTO 1', 'BOMBA AGUA RESFRIAMENTO 2', 'REDUTOR PONTE ROLANTE', 'VENTILADOR TORRE 1', 'COMPRESSOR DE AR 1', 'MOTOR PRINCIPAL FORNO'] },
    { sigla: 'LAM', titulo: 'Laminação', equipamentos: ['REDUTOR CADEIRA 1', 'REDUTOR CADEIRA 2', 'MOTOR CADEIRA 1', 'MOTOR CADEIRA 2', 'BOMBA HIDRAULICA 1', 'VENTILADOR MOTOR PRINCIPAL', 'TRANSPORTADOR DE ROLOS 1', 'BOMBA LUBRIFICACAO'] },
    { sigla: 'UTL', titulo: 'Utilidades', equipamentos: ['COMPRESSOR DE AR 2', 'COMPRESSOR DE AR 3', 'BOMBA CAPTACAO 1', 'BOMBA CAPTACAO 2', 'VENTILADOR TORRE 2', 'MOTOR BOMBA INCENDIO'] },
  ],
  Jeceaba: [
    { sigla: 'FOR', titulo: 'Forno de reaquecimento', equipamentos: ['VENTILADOR COMBUSTAO 1', 'VENTILADOR COMBUSTAO 2', 'MOTOR VENTILADOR 1', 'BOMBA AGUA FORNO', 'REDUTOR VIGA CAMINHANTE', 'EXAUSTOR FUMOS'] },
    { sigla: 'TRT', titulo: 'Tratamento térmico', equipamentos: ['BOMBA TEMPERA 1', 'BOMBA TEMPERA 2', 'REDUTOR ROLOS 1', 'TRANSPORTADOR DE ROLOS 2', 'MOTOR ROLOS 1', 'EXAUSTOR CABINE', 'COMPRESSOR DE AR 4'] },
    { sigla: 'ACB', titulo: 'Acabamento', equipamentos: ['MOTOR ROSQUEADEIRA', 'BOMBA HIDRAULICA 2', 'REDUTOR TESTE HIDROSTATICO', 'TRANSPORTADOR TC-07', 'VENTILADOR CABINE PINTURA', 'MOTOR TC-07'] },
  ],
  'Fábrica Sul': [
    { sigla: 'CAL', titulo: 'Caldeiras e utilidades', equipamentos: ['BOMBA ALIMENTACAO CALDEIRA 1', 'BOMBA ALIMENTACAO CALDEIRA 2', 'VENTILADOR TIRAGEM', 'MOTOR VENTILADOR TIRAGEM', 'COMPRESSOR DE AR 6', 'BOMBA CONDENSADO'] },
    { sigla: 'EMB', titulo: 'Embalagem', equipamentos: ['REDUTOR ESTEIRA 1', 'TRANSPORTADOR ESTEIRA 1', 'MOTOR ESTEIRA 1', 'EXAUSTOR SELADORA', 'BOMBA VACUO 1'] },
  ],
  Mineração: [
    { sigla: 'BRT', titulo: 'Britagem', equipamentos: ['MOTOR BRITADOR PRIMARIO', 'REDUTOR TC-01', 'TRANSPORTADOR TC-01', 'TRANSPORTADOR TC-02', 'EXAUSTOR DESPOEIRAMENTO 2', 'BOMBA DRENAGEM 1', 'MOTOR TC-02'] },
    { sigla: 'PEN', titulo: 'Peneiramento', equipamentos: ['PENEIRA VIBRATORIA 1', 'PENEIRA VIBRATORIA 2', 'PENEIRA VIBRATORIA 3', 'MOTOR PENEIRA 1', 'TRANSPORTADOR TC-05', 'BOMBA POLPA 1'] },
    { sigla: 'MOA', titulo: 'Moagem', equipamentos: ['MOINHO DE BOLAS 1', 'REDUTOR MOINHO 1', 'MOTOR MOINHO 1', 'BOMBA POLPA 2', 'BOMBA POLPA 3', 'CICLONE BOMBA ALIMENTACAO', 'COMPRESSOR DE AR 5'] },
  ],
}

/** Dois clientes na demonstração: a Vallourec (como sempre) e um cliente fictício com uma fábrica, para mostrar
 *  que cada empresa tem as próprias unidades, código de relatório, cidade e acesso no portal. */
export const CLIENTES_DEMO: CadastroClientes = {
  versao: 1,
  clientes: [
    ...CLIENTES_PADRAO.clientes,
    {
      nome: 'Alimentos Exemplo S.A.',
      codigo: 'AEX-{SIGLA}-{AAMM}{NN}',
      unidades: [{ nome: 'Fábrica Sul', descricao: 'Cliente fictício: caldeiras e embalagem. Código AEX-SIGLA.', rotas: true, cidade: 'Curitiba' }],
    },
  ],
}

// perfil de condição nos 6 meses (do mais antigo ao atual); 'R' = reprogramado no mês
const PERFIS: string[][] = [
  ['1', '1', '1', '1', '1', '1'],
  ['1', '1', '2', '3', '3', '4'], // degradando
  ['3', '4', '1', '1', '1', '1'], // corrigido depois do alarme
  ['1', '2', '1', '2', '1', '1'], // oscila
  ['1', '1', '1', '1', '2', '2'], // começando
  ['1', '1', '1', '1', '1', '1'],
  ['8', '8', '1', '1', '1', 'R'], // reserva, depois reprogramado
  ['2', '2', '3', '3', '3', '3'], // reincidente
]

export const tagDe = (sigla: string, i: number) => `DEMO-${sigla}-${String(10 * (i + 1)).padStart(3, '0')}`
const mesPasta = (mesRef: string) => `${mesRef.slice(5)}-${MESES_PASTA[Number(mesRef.slice(5)) - 1]}`
function mesesAte(mesRef: string, n: number) {
  const [a, m] = mesRef.split('-').map(Number)
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(a, m - 1 - (n - 1 - k), 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
  })
}

export function perfilDe(usina: string, ai: number, i: number) {
  const desloc = { Barreiro: 0, Jeceaba: 3, Mineração: 5, 'Fábrica Sul': 1 }[usina] ?? 0
  return PERFIS[(i + ai * 2 + desloc) % PERFIS.length]
}

export function rng(semente: number) {
  let a = semente
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ---------- planilhas ----------

function linhasDoMes(usina: string, mi: number): LinhaControle[] {
  const r = rng(mi * 97 + usina.length)
  return AREAS[usina].flatMap((area, ai) =>
    area.equipamentos.map((nome, i) => {
      const c = perfilDe(usina, ai, i)[mi]
      const sev = c === '4' ? 3.2 : c === '3' ? 2.2 : c === '2' ? 1.5 : 1
      return {
        plano: String(41000 + ai * 10 + (i % 3)),
        ordem: String(70000000 + mi * 1000 + ai * 100 + i),
        descricao: `VIB_${nome.replace(/ /g, '_')}`,
        executado: c !== 'R',
        local: tagDe(area.sigla, i),
        area: area.sigla,
        condicao: c === 'R' ? 'R' : c,
        motorAcc: +(sev * (1.2 + r() * 2)).toFixed(2),
        motorVel: +(sev * (0.8 + r() * 1.5)).toFixed(2),
      }
    }),
  )
}

function xlsxDe(linhas: LinhaControle[]): Blob {
  const cab = ['Plano', 'Ordem', 'Descrição', 'Execução', 'Local de instalação', 'Área', 'Condição', 'Motor m/s²', 'Motor mm/s']
  const dados = linhas.map((l) => [l.plano, l.ordem, l.descricao, l.executado, l.local, l.area, l.condicao, l.motorAcc, l.motorVel])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([cab, ...dados]), 'Vibração')
  return new Blob([XLSX.write(wb, { type: 'array', bookType: 'xlsx' })])
}

async function gravarBlob(dir: FileSystemDirectoryHandle, nome: string, b: Blob) {
  const w = await (await dir.getFileHandle(nome, { create: true })).createWritable()
  await w.write(b)
  await w.close()
}

// ---------- imagens fictícias ----------

function tela(l: number, a: number) {
  const c = new OffscreenCanvas(l, a)
  return { c, g: c.getContext('2d')! }
}
const jpeg = (c: OffscreenCanvas) => c.convertToBlob({ type: 'image/jpeg', quality: 0.9 })

async function imgTendencia(semente: number, subindo: boolean) {
  const { c, g } = tela(1200, 520)
  const r = rng(semente)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1200, 520)
  g.strokeStyle = '#e5e7eb'
  for (let y = 60; y < 480; y += 60) (g.beginPath(), g.moveTo(70, y), g.lineTo(1170, y), g.stroke())
  g.fillStyle = '#111'
  g.font = '600 22px Arial'
  g.fillText('Tendência — velocidade RMS (mm/s) — DEMONSTRAÇÃO', 70, 36)
  const y = (v: number) => 470 - v * 55
  g.setLineDash([10, 6])
  g.lineWidth = 2
  ;(g.strokeStyle = '#f59e0b'), g.beginPath(), g.moveTo(70, y(4.5)), g.lineTo(1170, y(4.5)), g.stroke()
  ;(g.strokeStyle = '#dc2626'), g.beginPath(), g.moveTo(70, y(7.1)), g.lineTo(1170, y(7.1)), g.stroke()
  g.setLineDash([])
  g.strokeStyle = '#1d4ed8'
  g.lineWidth = 3
  g.beginPath()
  for (let k = 0; k <= 60; k++) {
    const base = subindo ? 1.6 + Math.pow(k / 60, 2.2) * 5.6 : 2 + Math.sin(k / 6) * 0.4
    const v = base + (r() - 0.5) * 0.5
    const x = 70 + (k / 60) * 1100
    k ? g.lineTo(x, y(v)) : g.moveTo(x, y(v))
  }
  g.stroke()
  g.fillStyle = '#6b7280'
  g.font = '18px Arial'
  g.fillText('alerta 4,5', 1080, y(4.5) - 8)
  g.fillText('alarme 7,1', 1080, y(7.1) - 8)
  return jpeg(c)
}

async function imgEspectro(semente: number) {
  const { c, g } = tela(1200, 560)
  const r = rng(semente)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 1200, 560)
  g.fillStyle = '#111'
  g.font = '600 22px Arial'
  g.fillText('Espectro de velocidade — mancal LA radial — DEMONSTRAÇÃO', 60, 36)
  g.strokeStyle = '#9ca3af'
  g.beginPath()
  g.moveTo(60, 510)
  g.lineTo(1160, 510)
  g.stroke()
  g.strokeStyle = '#047857'
  g.lineWidth = 2
  g.beginPath()
  for (let x = 60; x <= 1160; x += 2) {
    const f = (x - 60) / 1100
    let v = 4 + r() * 6
    for (const [pico, alt] of [
      [0.08, 380],
      [0.16, 150],
      [0.24, 90],
      [0.52, 120],
      [0.55, 70],
    ] as const)
      v += alt * Math.exp(-Math.pow((f - pico) / 0.004, 2))
    x === 60 ? g.moveTo(x, 510 - v) : g.lineTo(x, 510 - v)
  }
  g.stroke()
  g.fillStyle = '#374151'
  g.font = '18px Arial'
  g.fillText('1X', 60 + 0.08 * 1100 - 8, 112)
  g.fillText('2X', 60 + 0.16 * 1100 - 8, 340)
  g.fillText('BPFO', 60 + 0.52 * 1100 - 18, 370)
  return jpeg(c)
}

async function imgFoto(semente: number) {
  const { c, g } = tela(900, 700)
  const r = rng(semente)
  const fundo = g.createLinearGradient(0, 0, 0, 700)
  fundo.addColorStop(0, '#9ca3af')
  fundo.addColorStop(1, '#4b5563')
  g.fillStyle = fundo
  g.fillRect(0, 0, 900, 700)
  g.fillStyle = '#374151'
  g.fillRect(0, 560, 900, 140)
  // motor
  const corpo = g.createLinearGradient(0, 260, 0, 520)
  corpo.addColorStop(0, `hsl(${200 + r() * 30} 45% 45%)`)
  corpo.addColorStop(1, `hsl(${200 + r() * 30} 45% 25%)`)
  g.fillStyle = corpo
  g.fillRect(120, 270, 380, 250)
  g.fillStyle = '#1f2937'
  for (let k = 0; k < 12; k++) g.fillRect(130 + k * 30, 270, 10, 250)
  g.fillRect(100, 520, 420, 40)
  // acoplamento e máquina movida
  g.fillStyle = '#d1d5db'
  g.fillRect(500, 370, 90, 50)
  g.fillStyle = '#b45309'
  g.fillRect(590, 300, 220, 220)
  g.fillStyle = '#78350f'
  g.fillRect(570, 520, 260, 40)
  g.fillStyle = '#fff'
  g.font = '600 24px Arial'
  g.fillText('FOTO ILUSTRATIVA — DEMONSTRAÇÃO', 210, 60)
  return jpeg(c)
}

const marcasFoto = (): Marca[] => [
  { id: novoId(), tipo: 'circulo', cor: 'vermelho', x1: 52, y1: 48, x2: 70, y2: 66 },
  { id: novoId(), tipo: 'seta', cor: 'amarelo', x1: 30, y1: 16, x2: 54, y2: 48 },
  { id: novoId(), tipo: 'texto', cor: 'amarelo', x1: 8, y1: 10, x2: 8, y2: 10, texto: 'Mancal LA' },
]
const marcasEspectro = (): Marca[] => [{ id: novoId(), tipo: 'retangulo', cor: 'vermelho', x1: 49, y1: 20, x2: 59, y2: 90 }]

// ---------- relatórios ----------

const FALHA_POR_MODO: Record<string, string> = {
  Desbalanceamento: 'desbalanceamento',
  Desalinhamento: 'desalinhamento',
  Rolamento: 'rolamento',
  Lubrificação: 'lubrificacao',
  Engrenamento: 'engrenamento',
  'Falha elétrica': 'eletrico',
  'Rigidez estrutural': 'folga-estrutural',
  Cavitação: 'cavitacao',
}
const MODO_POR_TIPO: Record<string, string[]> = {
  motor: ['Rolamento', 'Falha elétrica', 'Desbalanceamento'],
  bomba: ['Cavitação', 'Rolamento', 'Desalinhamento'],
  redutor: ['Engrenamento', 'Lubrificação', 'Rolamento'],
  ventilador: ['Desbalanceamento', 'Rolamento', 'Rigidez estrutural'],
  compressor: ['Rolamento', 'Desalinhamento', 'Lubrificação'],
  peneira: ['Rigidez estrutural', 'Rolamento', 'Lubrificação'],
  transportador: ['Rolamento', 'Desalinhamento', 'Lubrificação'],
  moinho: ['Engrenamento', 'Lubrificação', 'Rolamento'],
  outro: ['Rolamento', 'Desbalanceamento', 'Desalinhamento'],
}
const OBS_TECNICO: Record<string, string> = {
  Rolamento: 'Envelope com frequência de defeito de pista externa (BPFO) e harmônicos; ruído audível no mancal.',
  'Falha elétrica': 'Picos em 2x a frequência de linha com bandas laterais de polos; temperatura da carcaça normal.',
  Desbalanceamento: 'Amplitude em 1X predominante na radial horizontal, aumentando desde a última limpeza do rotor.',
  Cavitação: 'Ruído de banda larga em alta frequência; pressão de sucção abaixo do especificado durante a coleta.',
  Desalinhamento: 'Componente axial de 2X elevada no lado acoplado; marcas de desgaste no acoplamento.',
  Engrenamento: 'Frequência de engrenamento com bandas laterais do eixo de saída; tendência de alta no último trimestre.',
  Lubrificação: 'Aceleração em alta frequência elevada; ponto de lubrificação com graxa ressecada.',
  'Rigidez estrutural': 'Vibração 1X com fase variando entre os pés; parafuso de fixação com folga visível.',
}

function criticidadeDe(i: number): Criticidade {
  return (['A', 'P', 'B', 'A', 'C', 'B', 'A', 'P'] as const)[i % 8]
}

interface ImagensDemo {
  tendSobe: string
  tendEstavel: string
  espectro: string
  fotos: string[]
}

function anomaliaDemo(r: Relatorio, ai: number, i: number, nome: string, cond: string, mi: number, img: ImagensDemo | undefined): Anomalia {
  const tipo = tipoPorNome(nome)
  const modo = MODO_POR_TIPO[tipo][(i + ai) % 3]
  const t = TEXTOS_PADRAO.find((x) => x.id === FALHA_POR_MODO[modo]) ?? TEXTOS_PADRAO[0]
  const [g, u, tt] = cond === '4' ? [4, 4, 4] : cond === '3' ? [3, 3, 4] : [2, 3, 2]
  const eixo = {
    ...novoEixo(1, 'eixo-1'),
    nome: tipo === 'bomba' ? 'Bomba' : tipo === 'redutor' || tipo === 'moinho' ? 'Redutor' : tipo === 'ventilador' ? 'Ventilador' : 'Motor',
    falha: t.id,
    situacaoPadrao: t.situacao,
    recomendacaoPadrao: t.recomendacao,
    situacaoTecnico: OBS_TECNICO[modo] ?? '',
    recomendacaoTecnico: cond === '4' ? 'Programar intervenção na próxima parada (prazo do GUT).' : '',
    gut: { modo, g, u, t: tt, criticidade: criticidadeDe(i) },
  }
  const imagens: ImagemRef[] = []
  if (img) {
    imagens.push({ id: cond === '2' ? img.tendEstavel : img.tendSobe, slot: 'tendencia', nome: 'tendencia.jpg', ajuste: 'conter' })
    imagens.push({ id: img.espectro, slot: 'espectro', nome: 'espectro.jpg', ajuste: 'conter', marcas: cond === '4' ? marcasEspectro() : undefined })
    imagens.push({ id: img.fotos[(i + ai) % img.fotos.length], slot: 'foto', nome: 'foto.jpg', ajuste: 'preencher', marcas: cond !== '2' ? marcasFoto() : undefined })
  }
  return {
    equipamento: nome.charAt(0) + nome.slice(1).toLowerCase(),
    dataMedicao: `${r.mesReferencia}-${String(5 + ((i * 3 + ai) % 18)).padStart(2, '0')}`,
    reincidenteDesde: '',
    notasPR: cond === '4' ? `NPR ${50100 + mi * 10 + i}` : '',
    eixos: [eixo],
    imagens,
    finalizada: r.status !== 'rascunho' || i % 2 === 0,
  }
}

// ---------- saúde (outras técnicas) ----------

const OBS: Record<Exclude<Tecnica, 'vibracao'>, Record<number, string>> = {
  termografia: { 1: 'Sem pontos quentes.', 2: 'Aquecimento leve no mancal LA (ΔT 8 °C).', 3: 'Ponto quente no borne da fase S (ΔT 21 °C).', 4: 'Conexão com ΔT 45 °C: risco de falha.' },
  oleo: { 1: 'Óleo dentro dos limites.', 2: 'Viscosidade no limite inferior.', 3: 'Partículas de ferro acima do limite (ISO 4406 21/19/16).', 4: 'Água acima de 1000 ppm: trocar o óleo.' },
  ultrassom: { 1: 'Nível de ruído normal.', 2: 'Aumento de 6 dB no mancal.', 3: 'Aumento de 12 dB: falta de lubrificação.', 4: 'Aumento de 18 dB: dano no rolamento.' },
  eletrica: { 1: 'Corrente e isolamento normais.', 2: 'Desequilíbrio de corrente de 4%.', 3: 'Barra de rotor com indício de trinca.', 4: 'Isolamento abaixo do mínimo.' },
}
const QUEM: Record<Exclude<Tecnica, 'vibracao'>, string> = { termografia: 'Eduardo Alves', oleo: 'Laboratório (demo)', ultrassom: 'Bruno Lima', eletrica: 'Eduardo Alves' }

function registroDoMes(usina: string, mi: number, mesRef: string): RegistroSaude {
  const reg: RegistroSaude = {}
  AREAS[usina].forEach((area, ai) =>
    area.equipamentos.forEach((nome, i) => {
      const tag = tagDe(area.sigla, i)
      const vib = Number(perfilDe(usina, ai, i)[mi]) || 1
      const pesos = CRITERIOS_PADRAO.tipos.find((t) => t.id === tipoPorNome(nome))!.pesos
      const res = (tec: Exclude<Tecnica, 'vibracao'>, cond: number): Resultado => {
        const c = Math.min(4, Math.max(1, cond)) as 1 | 2 | 3 | 4
        return { cond: c, obs: OBS[tec][c], data: `${mesRef}-${String(8 + ((i + ai) % 15)).padStart(2, '0')}`, por: QUEM[tec] }
      }
      const it: RegistroSaude[string] = {}
      if (pesos.termografia && (mi + i) % 3 === 0) it.termografia = res('termografia', i === 4 && ai === 0 ? 3 : vib >= 4 ? 2 : 1)
      if (pesos.oleo && (mi + i + ai) % 2 === 0) it.oleo = res('oleo', vib >= 3 ? vib - 1 : i === 2 && ai === 1 && mi >= 3 ? 3 : 1)
      if (pesos.ultrassom && (i + ai) % 3 === 0) it.ultrassom = res('ultrassom', vib >= 3 ? 2 : 1)
      if (pesos.eletrica && mi % 3 === 2) it.eletrica = res('eletrica', i % 5 === 1 ? 2 : 1)
      if (Object.keys(it).length) reg[tag] = it
    }),
  )
  return reg
}

// ---------- montagem ----------

async function limpar(dir: FileSystemDirectoryHandle) {
  for await (const nome of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) await dir.removeEntry(nome, { recursive: true })
}

async function raizOpfs() {
  return navigator.storage.getDirectory()
}

let preparando: Promise<FileSystemDirectoryHandle> | undefined

/** Pasta da demonstração pronta (monta na primeira vez, num mês novo ou em versão nova). Uma montagem por vez. */
export function prepararDemo(progresso?: (t: string) => void): Promise<FileSystemDirectoryHandle> {
  preparando ??= montarSePreciso(progresso).finally(() => (preparando = undefined))
  return preparando
}

const suportada = () =>
  typeof navigator !== 'undefined' &&
  !!navigator.storage?.getDirectory &&
  typeof OffscreenCanvas !== 'undefined' &&
  typeof FileSystemFileHandle !== 'undefined' &&
  'createWritable' in FileSystemFileHandle.prototype

async function montarSePreciso(progresso?: (t: string) => void): Promise<FileSystemDirectoryHandle> {
  if (!suportada()) throw new Error('Este navegador não grava arquivos na pasta privada (OPFS).')
  const dir = await (await raizOpfs()).getDirectoryHandle(NOME_DIR, { create: true })
  const mes = hojeISO().slice(0, 7)
  try {
    const m = JSON.parse((await lerTexto(await subpasta(dir, [PASTA_VIBDOCS]), 'demo.json')) ?? '{}') as { versao?: number; mes?: string }
    if (m.versao === VERSAO && m.mes === mes) return dir
  } catch {
    /* ainda não montada */
  }
  await limpar(dir)
  await clear() // imagens e rascunhos de uma montagem anterior (o banco é só da demonstração)
  await montar(dir, mes, progresso ?? (() => {}))
  await gravarTexto(await subpasta(dir, [PASTA_VIBDOCS], true), 'demo.json', JSON.stringify({ versao: VERSAO, mes, criadoEm: new Date().toISOString() }))
  return dir
}

/** Apaga tudo o que a demonstração gravou neste navegador (pasta e banco da demo). A página é recarregada depois. */
export async function recomecarDemo() {
  await (await raizOpfs()).removeEntry(NOME_DIR, { recursive: true })
  await clear() // o banco do navegador da demonstração (modoDemo troca o banco padrão)
  sessionStorage.removeItem(CHAVE_CONTA)
}

async function montar(raiz: FileSystemDirectoryHandle, mesAtualRef: string, progresso: (t: string) => void) {
  const meses = mesesAte(mesAtualRef, 6)
  // os relatórios gerados abaixo já saem com o cliente, o código e a cidade de cada unidade
  definirConfigMemoria('clientes', CLIENTES_DEMO)
  progresso('criando contas…')
  // contas (senha de todas: demo1234)
  const repo = repoPasta(raiz)
  const criadas: Usuario[] = []
  for (const c of CONTAS_DEMO) {
    const u = await criarConta(repo, { nome: c.nome, email: `${c.id.slice(5)}@exemplo.com`, cargo: c.cargo, senha: SENHA_DEMO, telefone: '(31) 90000-0000' })
    criadas.push({ ...u, id: c.id, papel: c.papel, ativo: !c.pendente, pendente: c.pendente || undefined, usinas: c.usinas, nomeCompleto: `${c.nome} (fictício)` })
  }
  await repo.gravar(criadas)

  progresso('gerando imagens…')
  const img: ImagensDemo = {
    tendSobe: await guardarImagem(await imgTendencia(7, true)),
    tendEstavel: await guardarImagem(await imgTendencia(11, false)),
    espectro: await guardarImagem(await imgEspectro(5)),
    fotos: [await guardarImagem(await imgFoto(3)), await guardarImagem(await imgFoto(9)), await guardarImagem(await imgFoto(21))],
  }

  const tecnico: PerfilTecnico = { nome: 'Bruno Lima (fictício)', email: 'bruno@exemplo.com', telefone: '(31) 90000-0000' }
  const criterios: CriteriosSaude = { ...CRITERIOS_PADRAO, equipamentos: {} }
  const cadastro: Record<string, { nome?: string; localizacao?: string; nota?: string; notaAutor?: string; notaData?: string }> = {}

  for (const usina of Object.keys(AREAS)) {
    for (const [mi, mesRef] of meses.entries()) {
      progresso(`${usina}: ${mesRef}…`)
      const linhas = linhasDoMes(usina, mi)
      const dirMes = await subpasta(raiz, [PASTA_CONTROLE, usina, mesRef.slice(0, 4), mesPasta(mesRef)], true)
      await gravarBlob(dirMes, `Planilha de Controle ${usina} - ${MESES_PASTA[Number(mesRef.slice(5)) - 1]} ${mesRef.slice(0, 4)}.xlsx`, xlsxDe(linhas))

      // relatórios: meses passados emitidos; no mês atual, uma área de cada status (Barreiro com uma área sem relatório)
      for (const [ai, area] of AREAS[usina].entries()) {
        const atual = mi === meses.length - 1
        const status: StatusRelatorio | undefined = !atual ? 'emitido' : (['emitido', 'revisao', 'rascunho'] as const)[ai]
        if (atual && usina === 'Barreiro' && ai === 2) continue // falta fazer
        const r = novoRelatorio({ usina, sigla: area.sigla, mesReferencia: mesRef, sequencia: ai + 1, analista: tecnico.nome, perfil: tecnico, linhas })
        r.areaTitulo = area.titulo
        r.status = status
        r.dataExpedicao = `${mesRef}-${atual ? hojeISO().slice(8) : '28'}`
        if (status === 'emitido') r.emitidoEm = `${r.dataExpedicao}T17:00:00.000Z`
        r.criadoEm = r.atualizadoEm = `${mesRef}-20T12:00:00.000Z`
        const comImagens = mi >= meses.length - 2
        area.equipamentos.forEach((nome, i) => {
          const c = perfilDe(usina, ai, i)[mi]
          if (c === '2' || c === '3' || c === '4') r.anomalias[tagDe(area.sigla, i)] = anomaliaDemo(r, ai, i, nome, c, mi, comImagens ? img : undefined)
        })
        await salvarNaPasta(raiz, r)
        if (status === 'revisao' && usina === 'Barreiro') await comentariosDemo(raiz, r)
      }
      const reg = registroDoMes(usina, mi, mesRef)
      await gravarTexto(await subpasta(raiz, [PASTA_VIBDOCS, 'saude', usina], true), `${mesRef}.json`, JSON.stringify(reg, null, 1))
    }
    AREAS[usina].forEach((area, ai) =>
      area.equipamentos.forEach((nome, i) => {
        const tag = tagDe(area.sigla, i)
        criterios.equipamentos[tag] = { criticidade: criticidadeDe(i) }
        cadastro[tag] = { nome: nome.charAt(0) + nome.slice(1).toLowerCase(), localizacao: `${area.titulo} — ${usina}` }
        if (perfilDe(usina, ai, i) === PERFIS[7])
          Object.assign(cadastro[tag], {
            nota: 'Base com trinca soldada em 2025; conferir a fixação antes de concluir desalinhamento.',
            notaAutor: 'Carla Mendes',
            notaData: `${meses[2]}-15`,
          })
      }),
    )
  }

  // relatório avulso (Florestal), fora das planilhas
  const av = novoRelatorio({ usina: 'Florestal', sigla: 'SER', mesReferencia: mesAtualRef, sequencia: 1, analista: tecnico.nome, perfil: tecnico, linhas: [], avulso: true })
  av.areaTitulo = 'Serraria'
  av.status = 'rascunho'
  av.equipamentos = [
    { local: 'DEMO-SER-010', descricao: 'Picador de toras', condicao: '3', manual: true, executado: true },
    { local: 'DEMO-SER-020', descricao: 'Ventilador de secagem', condicao: '1', manual: true, executado: true },
  ]
  av.anomalias['DEMO-SER-010'] = anomaliaDemo(av, 0, 1, 'PICADOR DE TORAS', '3', 5, img)
  await salvarNaPasta(raiz, av)

  // bancos Omnitrend fictícios (um por área) e o vínculo TAG ↔ máquina já feito
  const vinculos: Vinculos = {}
  const meses12 = mesesAte(mesAtualRef, 12)
  for (const [usina, areas] of Object.entries(AREAS))
    for (const [ai, area] of areas.entries()) {
      progresso(`banco de vibração ${usina} ${area.sigla}…`)
      const equips = area.equipamentos.map((nome, i) => ({ tag: tagDe(area.sigla, i), nome, condicoes: [...Array(6).fill('1'), ...perfilDe(usina, ai, i)] }))
      const { arquivo, maquinas } = gerarBancoDemo(area, equips, meses12, hojeISO())
      const nome = `${area.sigla} (DEMO).mdb`
      await gravarBlob(await subpasta(raiz, [PASTA_BANCOS, usina, area.sigla], true), nome, new Blob([arquivo]))
      for (const m of maquinas) vinculos[m.tag] = { banco: `${usina}/${area.sigla}/${nome}`, no: m.no, caminho: m.caminho, descricao: m.caminho[1], automatico: true, por: 'demonstração', em: `${meses[0]}-01T12:00:00.000Z` }
    }

  const cfg = await subpasta(raiz, [PASTA_VIBDOCS, 'config'], true)
  await gravarTexto(cfg, 'vinculos-omnitrend.json', JSON.stringify({ versao: 1, atualizado: new Date().toISOString(), vinculos }, null, 1))
  await gravarTexto(cfg, 'clientes.json', JSON.stringify(CLIENTES_DEMO, null, 1))
  await gravarTexto(cfg, 'saude-criterios.json', JSON.stringify(criterios, null, 1))
  await gravarTexto(cfg, 'cadastro-equipamentos.json', JSON.stringify(cadastro, null, 1))
  progresso('pronto')
}

/** Relatório em revisão com conversa do revisor: um comentário aberto na anomalia (com resposta) e um resolvido. */
async function comentariosDemo(raiz: FileSystemDirectoryHandle, r: Relatorio) {
  const tag = Object.keys(r.anomalias)[0]
  if (tag) {
    const c = await comentar(raiz, r, tag, 'A tendência subiu bastante desde o mês passado. Vale incluir o espectro de envelope para confirmar o rolamento antes de recomendar a troca.', 'Carla Mendes (fictício)')
    await responder(raiz, r, c.id, 'Combinado, coleto o envelope amanhã e atualizo a anomalia.', 'Bruno Lima (fictício)')
  }
  const c2 = await comentar(raiz, r, 'relatorio', 'Conferir a data de expedição: está antes da última coleta.', 'Carla Mendes (fictício)')
  await responder(raiz, r, c2.id, 'Corrigido.', 'Bruno Lima (fictício)')
  await resolver(raiz, r, c2.id, 'Carla Mendes (fictício)')
}

// ---------- colegas online e eco da nuvem simulados ----------

const COLEGAS = [
  { id: 'demo-bruno', nome: 'Bruno Lima', papel: 'tecnico' as Papel, usina: 'Mineração', area: 'BRT', onde: 'relatório BRT' },
  { id: 'demo-carla', nome: 'Carla Mendes', papel: 'revisor' as Papel, usina: 'Barreiro', area: 'LAM', onde: 'relatório LAM' },
  { id: 'demo-ana', nome: 'Ana Souza', papel: 'admin' as Papel, usina: undefined, area: undefined, onde: 'início' },
]

/** Enquanto a demonstração está aberta: colegas "online" e o fluxo de eco respondendo (o selo da nuvem fica verde). */
export function iniciarSimulacao(raiz: FileSystemDirectoryHandle): () => void {
  let vivo = true
  const passo = async () => {
    if (!vivo) return
    try {
      const dir = await subpasta(raiz, [PASTA_VIBDOCS, 'sinais'], true)
      const agora = new Date().toISOString()
      for (const c of COLEGAS) await gravarTexto(dir, `${c.id}-demo-pc.json`, JSON.stringify({ ...c, enviadoEm: agora }))
      const ped = await subpasta(raiz, [PASTA_VIBDOCS, 'sinais', 'pedidos'], true)
      const eco = await subpasta(raiz, [PASTA_VIBDOCS, 'sinais', 'eco'], true)
      let respondeu = false
      for (const a of (await listar(ped)).arquivos) {
        const p = JSON.parse(await (await a.getFile()).text()) as { id: string; seq: number }
        const e = JSON.parse((await lerTexto(eco, a.name)) ?? '{}') as { seq?: number }
        if (e.seq === p.seq) continue
        await gravarTexto(eco, a.name, JSON.stringify({ id: p.id, seq: p.seq, recebidoNaNuvem: new Date().toISOString() }))
        respondeu = true
      }
      window.dispatchEvent(new Event('vibdocs:sinais'))
      void respondeu
    } catch {
      /* a próxima volta tenta de novo */
    }
  }
  const t0 = setTimeout(passo, 4000) // o eco "chega" alguns segundos depois do pedido
  const t = setInterval(passo, 20000)
  return () => {
    vivo = false
    clearTimeout(t0)
    clearInterval(t)
  }
}

// ---------- conta usada na demonstração ----------

export const CHAVE_CONTA = 'vibdocs.demo.conta'
export const contaDemo = () => sessionStorage.getItem(CHAVE_CONTA) ?? 'demo-ana'
export const escolherContaDemo = (id: string) => sessionStorage.setItem(CHAVE_CONTA, id)
