// Abre em segundo plano os bancos vinculados (um por vez, cada um no seu worker) e devolve a última coleta de cada TAG.
// Guarda o resultado por banco + data do arquivo: abrir outro relatório não relê um banco que não mudou.
import { BancoAberto, PASTA_BANCOS } from './cliente'

const cache = new Map<string, Map<number, number>>() // "caminho|modificado" → máquina → última coleta (s)

async function arquivoDoBanco(raiz: FileSystemDirectoryHandle, caminho: string): Promise<File> {
  let dir = await raiz.getDirectoryHandle(PASTA_BANCOS)
  const partes = caminho.split('/')
  for (const p of partes.slice(0, -1)) dir = await dir.getDirectoryHandle(p)
  return (await dir.getFileHandle(partes.at(-1)!)).getFile()
}

export async function lerColetas(
  raiz: FileSystemDirectoryHandle,
  grupos: Map<string, { tag: string; no: number }[]>,
  aoProgresso: (i: number, total: number, banco: string) => void,
  cancelado: () => boolean,
): Promise<{ datas: Record<string, Date>; falhas: string[] }> {
  const datas: Record<string, Date> = {}
  const falhas: string[] = []
  let i = 0
  for (const [caminho, itens] of grupos) {
    if (cancelado()) break
    aoProgresso(++i, grupos.size, caminho.split('/').at(-1) ?? caminho)
    let banco: BancoAberto | undefined
    try {
      const arq = await arquivoDoBanco(raiz, caminho)
      const chave = `${caminho}|${arq.lastModified}`
      let porMaquina = cache.get(chave)
      if (!porMaquina) {
        banco = await BancoAberto.abrir(arq, arq.name, arq.lastModified)
        porMaquina = new Map(itens.map((x) => [x.no, banco!.ultimaColeta(x.no)]))
        cache.set(chave, porMaquina)
      } else if (itens.some((x) => !porMaquina!.has(x.no))) {
        banco = await BancoAberto.abrir(arq, arq.name, arq.lastModified)
        for (const x of itens) if (!porMaquina.has(x.no)) porMaquina.set(x.no, banco.ultimaColeta(x.no))
      }
      for (const x of itens) {
        const t = porMaquina.get(x.no)
        if (t) datas[x.tag] = new Date(t * 1000)
      }
    } catch {
      falhas.push(caminho.split('/').at(-1) ?? caminho)
    } finally {
      banco?.fechar()
    }
  }
  return { datas, falhas }
}
