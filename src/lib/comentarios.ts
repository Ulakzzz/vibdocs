// Comentários do revisor no relatório "Em revisão". Um arquivo por mensagem (nunca dois colegas gravam o mesmo
// arquivo, então o OneDrive não cria conflito):
//   VibDocs/rascunhos/{Unidade}/{AAAA}/{MM}/{SIGLA}/comentarios/{id}.json        comentário
//   …/comentarios/{id}-r{n}.json                                                resposta
//   …/comentarios/{id}-ok.json                                                  marcado como resolvido
import { gravarTexto, listar, PASTA_VIBDOCS, subpasta } from './pasta'
import type { Relatorio } from './relatorio'

export interface Mensagem {
  id: string
  texto: string
  autor: string
  em: string
}
export interface Comentario extends Mensagem {
  /** 'relatorio' = o relatório inteiro; senão a TAG da anomalia */
  alvo: string
}
export interface Fio {
  c: Comentario
  respostas: Mensagem[]
  resolvido?: { autor: string; em: string }
}

type Ref = Pick<Relatorio, 'usina' | 'mesReferencia' | 'sigla'>
const caminho = (r: Ref) => {
  const [aaaa, mm] = r.mesReferencia.split('-')
  return [PASTA_VIBDOCS, 'rascunhos', r.usina, aaaa, mm, r.sigla || 'SEM-SIGLA', 'comentarios']
}
const novoIdCom = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

/** Junta os arquivos da pasta em fios (comentário + respostas + resolvido), mais antigos primeiro. */
export function montarFios(arquivos: Record<string, string>): Fio[] {
  const fios = new Map<string, Fio>()
  const ler = (t: string) => {
    try {
      return JSON.parse(t)
    } catch {
      return undefined
    }
  }
  for (const [nome, t] of Object.entries(arquivos)) {
    const m = /^([a-z0-9]+)\.json$/.exec(nome)
    const c = m && ler(t)
    if (c && typeof c.texto === 'string') fios.set(m[1], { c: { ...c, id: m[1], alvo: c.alvo || 'relatorio' }, respostas: [] })
  }
  for (const [nome, t] of Object.entries(arquivos)) {
    const r = /^([a-z0-9]+)-r([a-z0-9]+)\.json$/.exec(nome)
    const ok = /^([a-z0-9]+)-ok\.json$/.exec(nome)
    const fio = fios.get((r ?? ok)?.[1] ?? '')
    const v = fio && ler(t)
    if (!fio || !v) continue
    if (r && typeof v.texto === 'string') fio.respostas.push({ ...v, id: r[2] })
    if (ok) fio.resolvido = { autor: String(v.autor ?? ''), em: String(v.em ?? '') }
  }
  const lista = [...fios.values()]
  for (const f of lista) f.respostas.sort((a, b) => a.em.localeCompare(b.em))
  return lista.sort((a, b) => a.c.em.localeCompare(b.c.em))
}

export async function lerComentarios(raiz: FileSystemDirectoryHandle, r: Ref): Promise<Fio[]> {
  let dir: FileSystemDirectoryHandle
  try {
    dir = await subpasta(raiz, caminho(r))
  } catch {
    return []
  }
  const arquivos: Record<string, string> = {}
  for (const a of (await listar(dir)).arquivos) if (a.name.endsWith('.json')) arquivos[a.name] = await (await a.getFile()).text()
  return montarFios(arquivos)
}

const pasta = (raiz: FileSystemDirectoryHandle, r: Ref) => subpasta(raiz, caminho(r), true)
const agora = () => new Date().toISOString()

export async function comentar(raiz: FileSystemDirectoryHandle, r: Ref, alvo: string, texto: string, autor: string) {
  const c: Comentario = { id: novoIdCom(), alvo, texto: texto.trim(), autor, em: agora() }
  await gravarTexto(await pasta(raiz, r), `${c.id}.json`, JSON.stringify(c, null, 1))
  return c
}
export async function responder(raiz: FileSystemDirectoryHandle, r: Ref, id: string, texto: string, autor: string) {
  const m: Mensagem = { id: novoIdCom(), texto: texto.trim(), autor, em: agora() }
  await gravarTexto(await pasta(raiz, r), `${id}-r${m.id}.json`, JSON.stringify(m, null, 1))
  return m
}
export async function resolver(raiz: FileSystemDirectoryHandle, r: Ref, id: string, autor: string) {
  await gravarTexto(await pasta(raiz, r), `${id}-ok.json`, JSON.stringify({ autor, em: agora() }, null, 1))
}
export async function reabrir(raiz: FileSystemDirectoryHandle, r: Ref, id: string) {
  await (await pasta(raiz, r)).removeEntry(`${id}-ok.json`).catch(() => {})
}

export const abertos = (fios: Fio[], alvo?: string) => fios.filter((f) => !f.resolvido && (alvo === undefined || f.c.alvo === alvo))
