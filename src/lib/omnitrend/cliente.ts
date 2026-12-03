// Acesso aos bancos Omnitrend da pasta "Banco de Dados - Vibração" (SharePoint sincronizado).
// O Power Automate atualiza os arquivos a cada 3 h (7h–16h); o app relê quando a data do arquivo muda.
import { listar } from '../pasta'
import type { Espectro, MarcadorOT, NoOT, PontoSerie, ResumoBanco, TarefaOT } from './ler'

export const PASTA_BANCOS = 'Banco de Dados - Vibração'

export interface ArquivoBanco {
  caminho: string // relativo à pasta dos bancos, ex.: "Barreiro/LAA/Banco LAA - Vallourec.mdb"
  nome: string
  tamanho: number
  modificado: number
  obter: () => Promise<File>
  usina: string // 1ª pasta (Barreiro, Jeceaba, Mineração)
  tipo: TipoBanco
}

/** principal = o banco da área; cópia = cópia de um notebook (…-MGS-LT-NOME, …-DESKTOP-…); demais = backup, modelo, desativado */
export type TipoBanco = 'principal' | 'copia' | 'backup' | 'modelo' | 'desativado'

export function tipoDoBanco(caminho: string, tamanho: number): TipoBanco {
  const c = caminho.toUpperCase()
  if (/ \(DEMO\)\.MDB$/.test(c)) return 'principal' // banco fictício da demonstração (pequeno, mas é o principal da área)
  if (/(^|\/)BACKUP(\/|$)|BACKUP/.test(c)) return 'backup'
  if (/DESATIVAD|EM CONSTRU/.test(c)) return 'desativado'
  if (/MODELO|(^|\/)BASE\.MDB$|TEMPLATE/.test(c) || tamanho < 8e6) return 'modelo'
  if (/-(MGS-?LT|MGST|DESKTOP|DELL|LT)-|-\d+\.(MDB|ACCDB)$/.test(c)) return 'copia'
  return 'principal'
}

/** Bancos prováveis para uma TAG: a sigla da área (LAA, AJU, DWS…) aparece no caminho do banco. */
export function bancosProvaveis(arquivos: ArquivoBanco[], tag: string, usina: string): ArquivoBanco[] {
  const partes = tag.toUpperCase().split('-').filter((p) => /^[A-Z][A-Z0-9]{1,5}$/.test(p) && !['VS01', 'VM52'].includes(p))
  return arquivos
    .filter((a) => a.tipo === 'principal' && (!usina || a.usina === usina))
    .map((a) => ({ a, n: partes.filter((p) => new RegExp(`(^|[^A-Z])${p}([^A-Z]|$)`).test(a.caminho.toUpperCase())).length }))
    .filter((x) => x.n > 0)
    .sort((x, y) => y.n - x.n)
    .map((x) => x.a)
}

/** Lista os .mdb da pasta (com subpastas por usina/área). */
export async function listarBancos(raiz: FileSystemDirectoryHandle): Promise<ArquivoBanco[]> {
  let dir: FileSystemDirectoryHandle
  try {
    dir = await raiz.getDirectoryHandle(PASTA_BANCOS)
  } catch {
    return []
  }
  const out: ArquivoBanco[] = []
  const andar = async (d: FileSystemDirectoryHandle, prefixo: string, nivel: number) => {
    const { pastas, arquivos } = await listar(d)
    for (const a of arquivos)
      if (/\.(mdb|accdb)$/i.test(a.name)) {
        const f = await a.getFile()
        const caminho = prefixo + a.name
        out.push({
          caminho,
          nome: a.name,
          tamanho: f.size,
          modificado: f.lastModified,
          obter: () => a.getFile(),
          usina: caminho.split('/')[0],
          tipo: tipoDoBanco(caminho, f.size),
        })
      }
    if (nivel < 4) for (const p of pastas) await andar(await d.getDirectoryHandle(p), `${prefixo}${p}/`, nivel + 1)
  }
  await andar(dir, '', 0)
  return out.sort((a, b) => a.caminho.localeCompare(b.caminho, 'pt-BR'))
}

/** Banco aberto no worker. Um por vez (o arquivo é grande). */
export class BancoAberto {
  resumo: ResumoBanco
  nome: string
  modificado: number
  private worker: Worker
  private seq = 0
  private espera = new Map<number, { ok: (v: unknown) => void; falha: (e: Error) => void }>()
  porId: Map<number, NoOT>
  filhos: Map<number, NoOT[]>
  tarefasDoPonto: Map<number, TarefaOT[]>

  private constructor(worker: Worker, resumo: ResumoBanco, nome: string, modificado: number) {
    this.worker = worker
    this.resumo = resumo
    this.nome = nome
    this.modificado = modificado
    this.porId = new Map(resumo.nos.map((n) => [n.id, n]))
    this.filhos = new Map()
    for (const n of resumo.nos) this.filhos.set(n.pai, [...(this.filhos.get(n.pai) ?? []), n])
    this.tarefasDoPonto = new Map()
    for (const t of resumo.tarefas) this.tarefasDoPonto.set(t.ponto, [...(this.tarefasDoPonto.get(t.ponto) ?? []), t])
    worker.onmessage = (ev) => {
      const { id, ok, erro } = ev.data as { id: number; ok?: unknown; erro?: string }
      const e = this.espera.get(id)
      this.espera.delete(id)
      if (erro) e?.falha(new Error(erro))
      else e?.ok(ok)
    }
  }

  /** sinal: cancelar no meio da leitura encerra o worker na hora (o arquivo tem centenas de MB). */
  static async abrir(arquivo: File | Blob, nome: string, modificado: number, sinal?: AbortSignal): Promise<BancoAberto> {
    if (sinal?.aborted) throw new DOMException('Leitura cancelada.', 'AbortError')
    const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    let parar: (() => void) | undefined
    try {
      const resumo = await new Promise<ResumoBanco>((ok, falha) => {
        parar = () => falha(new DOMException('Leitura cancelada.', 'AbortError'))
        sinal?.addEventListener('abort', parar)
        worker.onmessage = (ev) => (ev.data.erro ? falha(new Error(ev.data.erro)) : ok(ev.data.ok))
        worker.onerror = (e) => falha(new Error(e.message || 'Falha ao abrir o banco.'))
        worker.postMessage({ id: 0, tipo: 'abrir', arquivo })
      })
      return new BancoAberto(worker, resumo, nome, modificado)
    } catch (e) {
      worker.terminate() // falhou ou foi cancelado: não deixa o worker (e a memória dele) para trás
      throw e
    } finally {
      if (parar) sinal?.removeEventListener('abort', parar)
    }
  }

  private pedir<T>(msg: Record<string, unknown>): Promise<T> {
    const id = ++this.seq
    return new Promise<T>((ok, falha) => {
      this.espera.set(id, { ok: ok as (v: unknown) => void, falha })
      this.worker.postMessage({ id, ...msg })
    })
  }
  series(jobs: number[]) {
    return this.pedir<Record<number, PontoSerie[]>>({ tipo: 'serie', jobs })
  }
  espectros(job: number) {
    return this.pedir<Espectro[]>({ tipo: 'espectros', job })
  }
  fechar() {
    this.worker.terminate()
  }

  /** Caminho de nomes do nó até a raiz (sem os modelos). */
  caminho(id: number): string[] {
    const p: string[] = []
    for (let n = this.porId.get(id); n; n = this.porId.get(n.pai)) p.unshift(n.nome)
    return p
  }
  /** Máquinas (nó tipo 1) de verdade: tira os modelos/templates. */
  maquinas(): NoOT[] {
    return this.resumo.nos.filter((n) => n.tipo === 1 && !/^(modelo|new template|template)/i.test(n.nome) && this.caminho(n.id).length > 1)
  }
  /** Componentes → pontos → tarefas de uma máquina. */
  estrutura(maquina: number) {
    return (this.filhos.get(maquina) ?? [])
      .filter((c) => c.tipo === 2)
      .map((c) => ({
        componente: c,
        dados: this.resumo.componentes.find((x) => x.id === c.id),
        pontos: (this.filhos.get(c.id) ?? [])
          .filter((p) => p.tipo === 3)
          .map((p) => ({ ponto: p, tarefas: this.tarefasDoPonto.get(p.id) ?? [] })),
      }))
  }
  /** Marcadores da cinemática válidos para um ponto: os do ponto, do componente e da máquina (sem repetir). */
  marcadores(ponto: number): MarcadorOT[] {
    const vistos = new Set<string>()
    const out: MarcadorOT[] = []
    for (let n = this.porId.get(ponto); n && n.tipo !== 0; n = this.porId.get(n.pai))
      for (const m of this.resumo.cinematica?.[n.id] ?? []) {
        const k = `${m.grupo}|${m.nome}|${m.ordem ?? ''}|${m.hz ?? ''}`
        if (!vistos.has(k)) vistos.add(k), out.push(m)
      }
    return out
  }
  /** Data (s) da última coleta da máquina, em qualquer tarefa (global, espectro, sinal). */
  ultimaColeta(maquina: number): number {
    const guardada = this.coletas.get(maquina)
    if (guardada !== undefined) return guardada
    let t = 0
    for (const c of this.estrutura(maquina)) for (const p of c.pontos) for (const x of p.tarefas) t = Math.max(t, x.ultima?.t ?? 0)
    this.coletas.set(maquina, t)
    return t
  }
  private coletas = new Map<number, number>()
  /** Pior situação atual da máquina pelos limites das tarefas de valor global. */
  situacao(maquina: number): 'alarme' | 'alerta' | 'ok' | 'sem' {
    let pior: 'alarme' | 'alerta' | 'ok' | 'sem' = 'sem'
    for (const c of this.estrutura(maquina))
      for (const p of c.pontos)
        for (const t of p.tarefas) {
          const v = t.ultima?.v
          if (v === undefined || !t.limites) continue
          if (t.limites.alarme !== undefined && v >= t.limites.alarme) return 'alarme'
          if (t.limites.alerta !== undefined && v >= t.limites.alerta) pior = 'alerta'
          else if (pior === 'sem') pior = 'ok'
        }
    return pior
  }
}
