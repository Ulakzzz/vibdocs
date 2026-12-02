// Sinais de presença e eco da nuvem (pasta VibDocs/sinais do SharePoint sincronizado).
// - VibDocs/sinais/{id}.json         presença, regravado a cada minuto
// - VibDocs/sinais/pedidos/{id}.json pedido de eco, a cada 10 min (o fluxo "Eco dos sinais" vigia esta pasta)
// - VibDocs/sinais/eco/{id}.json     resposta gravada pelo fluxo na nuvem
// O eco prova que o que este PC grava chega ao SharePoint; sem eco o selo nunca fica verde.
import { gravarTexto, lerTexto, listar, PASTA_VIBDOCS, subpasta } from './pasta'
import type { Papel } from './usuarios'

export interface Sinal {
  id: string
  nome: string
  papel: Papel
  usina?: string
  area?: string
  onde: string
  enviadoEm: string
}
export interface Pedido {
  id: string
  seq: number
  enviadoEm: string
}
export interface Eco {
  id: string
  seq: number
  recebidoNaNuvem: string
}
export type EstadoSelo = 'oculto' | 'verificando' | 'ok' | 'parado'

const MIN = 60000
export const ONLINE_MS = 5 * MIN
export const PARADO_MS = 20 * MIN
export const PROVA_MS = 25 * MIN

/** Outras pessoas com sinal nos últimos 5 min (uma vez por pessoa, o sinal mais novo). */
export function online(sinais: Sinal[], euId: string, agora: number): Sinal[] {
  const porId = new Map<string, Sinal>()
  for (const s of sinais) {
    const t = Date.parse(s.enviadoEm)
    if (s.id === euId || !Number.isFinite(t) || agora - t > ONLINE_MS) continue
    const atual = porId.get(s.id)
    if (!atual || Date.parse(atual.enviadoEm) < t) porId.set(s.id, s)
  }
  return [...porId.values()]
}

/** Selo da nuvem. Só vale eco que responde exatamente a um pedido desta sessão (deste computador):
 *  pedido sem resposta há mais de 20 min = parado; resposta a um pedido feito há no máximo 25 min = ok; senão, verificando. */
export function estadoSelo(p: { pasta: boolean; pedidos: Pedido[]; eco?: Eco; agora: number }): EstadoSelo {
  if (!p.pasta) return 'oculto'
  const respondido = p.eco ? p.pedidos.find((x) => x.seq === p.eco!.seq) : undefined
  const ate = respondido?.seq ?? -Infinity
  if (p.pedidos.some((x) => x.seq > ate && p.agora - Date.parse(x.enviadoEm) > PARADO_MS)) return 'parado'
  if (respondido && p.agora - Date.parse(respondido.enviadoEm) <= PROVA_MS) return 'ok'
  return 'verificando'
}

/** Nome dos arquivos de sinal/pedido/eco: um por pessoa E por computador (dois PCs da mesma pessoa não se misturam). */
export const chaveSinal = (usuarioId: string, pc: string) => `${usuarioId}-${pc}`

/** Identificador deste navegador/computador, guardado no localStorage. */
export function idDoComputador(): string {
  const K = 'vibdocs.pc'
  let v = localStorage.getItem(K)
  if (!v) {
    v = Math.random().toString(36).slice(2, 8)
    localStorage.setItem(K, v)
  }
  return v
}

export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return '?'
  const primeira = partes[0][0]
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] : ''
  return (primeira + ultima).toUpperCase()
}

const CORES = ['#378ADD', '#1D9E75', '#D85A30', '#7F77DD', '#D4537E', '#BA7517']
export function corDoId(id: string): string {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return CORES[h % CORES.length]
}

export function textoPresenca(s: Sinal, agora: number): string {
  const min = Math.floor((agora - Date.parse(s.enviadoEm)) / MIN)
  return `${s.nome} · ${s.onde} · ${min < 1 ? 'agora' : `há ${min} min`}`
}

// ---------- leitura e gravação na pasta ----------

const PASTA = [PASTA_VIBDOCS, 'sinais']
const nomeArq = (id: string) => `${id.replace(/[^\w-]/g, '_')}.json`

export async function gravarSinal(raiz: FileSystemDirectoryHandle, s: Sinal, chave: string) {
  await gravarTexto(await subpasta(raiz, PASTA, true), nomeArq(chave), JSON.stringify(s))
}

export async function gravarPedido(raiz: FileSystemDirectoryHandle, p: Pedido) {
  await gravarTexto(await subpasta(raiz, [...PASTA, 'pedidos'], true), nomeArq(p.id), JSON.stringify(p))
}

/** Sinais de presença de todos (arquivos .json da pasta sinais; pedidos/ e eco/ ficam de fora). Arquivo ruim é ignorado. */
export async function lerSinais(raiz: FileSystemDirectoryHandle): Promise<Sinal[]> {
  let dir: FileSystemDirectoryHandle
  try {
    dir = await subpasta(raiz, PASTA)
  } catch {
    return []
  }
  const out: Sinal[] = []
  for (const a of (await listar(dir)).arquivos) {
    if (!a.name.endsWith('.json')) continue
    try {
      const s = JSON.parse(await (await a.getFile()).text()) as Sinal
      if (s && typeof s.id === 'string' && typeof s.nome === 'string' && typeof s.enviadoEm === 'string') out.push(s)
    } catch {
      /* meio sincronizado ou só na nuvem: fica para a próxima leitura */
    }
  }
  return out
}

export async function lerEco(raiz: FileSystemDirectoryHandle, chave: string): Promise<Eco | undefined> {
  try {
    const txt = await lerTexto(await subpasta(raiz, [...PASTA, 'eco']), nomeArq(chave))
    const e = txt ? (JSON.parse(txt) as Eco) : undefined
    return e && typeof e.seq === 'number' ? e : undefined
  } catch {
    return undefined
  }
}
