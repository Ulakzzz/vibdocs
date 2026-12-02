// Abre em segundo plano os bancos vinculados (um por vez, cada um no seu worker) e devolve a última coleta de cada TAG.
// Guarda o resultado por banco + data do arquivo: abrir outro relatório não relê um banco que não mudou.
// As leituras passam por uma fila única (nunca dois bancos grandes na memória ao mesmo tempo) e o cancelamento
// encerra o worker no meio da leitura.
import { BancoAberto, PASTA_BANCOS } from './cliente'

const cache = new Map<string, Map<number, number>>() // "caminho|modificado" → máquina → última coleta (s)
let fila: Promise<unknown> = Promise.resolve()

async function arquivoDoBanco(raiz: FileSystemDirectoryHandle, caminho: string): Promise<File> {
  let dir = await raiz.getDirectoryHandle(PASTA_BANCOS)
  const partes = caminho.split('/')
  for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p)
  return (await dir.getFileHandle(partes.at(-1)!)).getFile()
}

export interface Falha {
  banco: string
  motivo: 'ausente' | 'ilegivel'
}

export function lerColetas(
  raiz: FileSystemDirectoryHandle,
  grupos: Map<string, { tag: string; no: number }[]>,
  aoProgresso: (i: number, total: number, banco: string) => void,
  sinal: AbortSignal,
): Promise<{ datas: Record<string, Date>; falhas: Falha[] }> {
  const vez = fila.then(() => ler(raiz, grupos, aoProgresso, sinal))
  fila = vez.catch(() => undefined)
  return vez
}

async function ler(
  raiz: FileSystemDirectoryHandle,
  grupos: Map<string, { tag: string; no: number }[]>,
  aoProgresso: (i: number, total: number, banco: string) => void,
  sinal: AbortSignal,
) {
  const datas: Record<string, Date> = {}
  const falhas: Falha[] = []
  let i = 0
  for (const [caminho, itens] of grupos) {
    if (sinal.aborted) break
    const nome = caminho.split('/').at(-1) ?? caminho
    aoProgresso(++i, grupos.size, nome)
    let banco: BancoAberto | undefined
    try {
      let arq: File
      try {
        arq = await arquivoDoBanco(raiz, caminho)
      } catch (e) {
        falhas.push({ banco: nome, motivo: e instanceof DOMException && e.name === 'NotFoundError' ? 'ausente' : 'ilegivel' })
        continue
      }
      const chave = `${caminho}|${arq.lastModified}`
      let porMaquina = cache.get(chave)
      if (!porMaquina || itens.some((x) => !porMaquina!.has(x.no))) {
        banco = await BancoAberto.abrir(arq, arq.name, arq.lastModified, sinal)
        porMaquina ??= new Map()
        for (const x of itens) if (!porMaquina.has(x.no)) porMaquina.set(x.no, banco.ultimaColeta(x.no))
        cache.set(chave, porMaquina)
      }
      for (const x of itens) {
        const t = porMaquina.get(x.no)
        if (t) datas[x.tag] = new Date(t * 1000)
      }
    } catch (e) {
      if (sinal.aborted) break
      falhas.push({ banco: nome, motivo: e instanceof DOMException && e.name === 'NotFoundError' ? 'ausente' : 'ilegivel' })
    } finally {
      banco?.fechar()
    }
  }
  return { datas, falhas }
}
