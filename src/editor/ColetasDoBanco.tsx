// Ao abrir um relatório: lê em segundo plano os bancos vinculados e põe a última coleta nas datas de medição vazias.
import { useEffect, useRef, useState } from 'react'
import { agruparPorBanco, aplicarColetas } from '../lib/omnitrend/coletas'
import { lerColetas } from '../lib/omnitrend/lerColetas'
import { lerVinculos } from '../lib/omnitrend/vinculos'
import { anomaliaDe, equipamentosAnomalia, type Relatorio } from '../lib/relatorio'
import { avisar } from '../ui/Avisos'

type Atualizar = (f: (r: Relatorio) => Relatorio) => void
const chaveDe = (r: Relatorio) => `${r.usina}/${r.mesReferencia}/${r.sigla}`

export function ColetasDoBanco({ r, raiz, atualizar }: { r: Relatorio; raiz?: FileSystemDirectoryHandle; atualizar: Atualizar }) {
  const [lendo, setLendo] = useState<string>()
  const atual = useRef(r)
  atual.current = r
  const chave = chaveDe(r)

  useEffect(() => {
    if (!raiz || atual.current.avulso) return
    let cancelado = false
    void (async () => {
      const rel = atual.current
      const tags = equipamentosAnomalia(rel)
        .filter((e) => !anomaliaDe(rel, e).dataMedicao.trim())
        .map((e) => e.local)
      if (!tags.length) return
      const grupos = agruparPorBanco(tags, await lerVinculos(raiz))
      if (!grupos.size || cancelado) return
      const { datas, falhas } = await lerColetas(
        raiz,
        grupos,
        (i, n, nome) => setLendo(`Lendo ${n > 1 ? `bancos ${i}/${n}` : 'o banco'} do Omnitrend (${nome}) para a data da medição…`),
        () => cancelado,
      )
      setLendo(undefined)
      if (cancelado) return
      const { preenchidas } = aplicarColetas(atual.current, datas)
      if (preenchidas) atualizar((x) => (chaveDe(x) === chave ? aplicarColetas(x, datas).relatorio : x))
      if (preenchidas || falhas.length)
        avisar(
          [
            preenchidas && `Data da medição preenchida pela última coleta do banco em ${preenchidas} anomalia${preenchidas === 1 ? '' : 's'}.`,
            falhas.length && `Não consegui ler ${falhas.join(', ')} (OneDrive fechado ou arquivo só na nuvem?).`,
          ]
            .filter(Boolean)
            .join(' '),
          falhas.length ? 'info' : 'ok',
        )
    })().catch(() => setLendo(undefined))
    return () => {
      cancelado = true
      setLendo(undefined)
    }
    // relê ao trocar de relatório ou de pasta, não a cada edição
  }, [chave, raiz, atualizar])

  return lendo ? (
    <p className="coletas-lendo" role="status">
      <span className="h-2 w-2 animate-pulse rounded-full bg-sinal" aria-hidden />
      {lendo}
    </p>
  ) : null
}
