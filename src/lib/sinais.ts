// Sinais de presença e eco da nuvem (pasta VibDocs/sinais do SharePoint sincronizado).
// - VibDocs/sinais/{id}.json         presença, regravado a cada minuto
// - VibDocs/sinais/pedidos/{id}.json pedido de eco, a cada 10 min (o fluxo "Eco dos sinais" vigia esta pasta)
// - VibDocs/sinais/eco/{id}.json     resposta gravada pelo fluxo na nuvem
// O eco prova que o que este PC grava chega ao SharePoint; sem eco o selo nunca fica verde.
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

/** Pedido ainda sem eco há mais de 20 min = parado; algum pedido desta sessão respondido = ok; senão, verificando. */
export function estadoSelo(p: { pasta: boolean; pedidos: Pedido[]; eco?: Eco; agora: number }): EstadoSelo {
  if (!p.pasta) return 'oculto'
  const respondido = p.eco?.seq ?? -Infinity
  if (p.pedidos.some((x) => x.seq > respondido && p.agora - Date.parse(x.enviadoEm) > PARADO_MS)) return 'parado'
  if (p.eco && p.pedidos.some((x) => respondido >= x.seq)) return 'ok'
  return 'verificando'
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
