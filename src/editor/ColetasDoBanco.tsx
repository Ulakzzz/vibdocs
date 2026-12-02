// Ao abrir um relatório: lê em segundo plano os bancos vinculados e põe a última coleta nas datas de medição vazias.
// Não roda em relatório emitido nem para quem só lê (abrir para olhar não pode reescrever o relatório).
import { useEffect, useRef, useState } from 'react'
import { agruparPorBanco, aplicarColetas } from '../lib/omnitrend/coletas'
import { lerColetas } from '../lib/omnitrend/lerColetas'
import { lerVinculos } from '../lib/omnitrend/vinculos'
import { anomaliaDe, equipamentosAnomalia, type Relatorio } from '../lib/relatorio'
import { avisar } from '../ui/Avisos'

type Atualizar = (f: (r: Relatorio) => Relatorio) => void
const chaveDe = (r: Relatorio) => `${r.usina}/${r.mesReferencia}/${r.sigla}/${r.criadoEm ?? ''}`
const lista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : (l[0] ?? ''))

export function ColetasDoBanco({ r, raiz, atualizar, pode }: { r: Relatorio; raiz?: FileSystemDirectoryHandle; atualizar: Atualizar; pode: boolean }) {
  const [lendo, setLendo] = useState<string>()
  const atual = useRef(r)
  atual.current = r
  const chave = chaveDe(r)
  const ativo = !!raiz && pode && !r.avulso && r.status !== 'emitido'

  useEffect(() => {
    if (!ativo || !raiz) return
    const ctrl = new AbortController()
    void (async () => {
      const rel = atual.current
      const tags = equipamentosAnomalia(rel)
        .filter((e) => !anomaliaDe(rel, e).dataMedicao.trim())
        .map((e) => e.local)
      if (!tags.length) return
      const grupos = agruparPorBanco(tags, await lerVinculos(raiz))
      if (!grupos.size || ctrl.signal.aborted) return
      const { datas, falhas } = await lerColetas(
        raiz,
        grupos,
        (i, n, nome) => setLendo(`Lendo ${n > 1 ? `bancos ${i}/${n}` : 'o banco'} do Omnitrend (${nome}) para a data da medição…`),
        ctrl.signal,
      )
      setLendo(undefined)
      if (ctrl.signal.aborted) return
      const { preenchidas } = aplicarColetas(atual.current, datas)
      if (preenchidas) atualizar((x) => (chaveDe(x) === chave ? aplicarColetas(x, datas).relatorio : x))
      const ausentes = falhas.filter((f) => f.motivo === 'ausente').map((f) => f.banco)
      const ilegiveis = falhas.filter((f) => f.motivo === 'ilegivel').map((f) => f.banco)
      const texto = [
        preenchidas && `Data da medição preenchida pela última coleta do banco em ${preenchidas} anomalia${preenchidas === 1 ? '' : 's'}.`,
        ausentes.length && `${lista(ausentes)} não ${ausentes.length > 1 ? 'estão' : 'está'} na pasta dos bancos: refaça o vínculo.`,
        ilegiveis.length && `Não consegui ler ${lista(ilegiveis)} (OneDrive fechado ou arquivo só na nuvem?).`,
      ]
        .filter(Boolean)
        .join(' ')
      if (texto) avisar(texto, falhas.length ? 'info' : 'ok')
    })().catch(() => setLendo(undefined))
    return () => {
      ctrl.abort()
      setLendo(undefined)
    }
    // relê ao trocar de relatório ou de pasta, não a cada edição
  }, [chave, raiz, ativo, atualizar])

  return lendo ? (
    <p className="coletas-lendo" role="status">
      <span className="h-2 w-2 animate-pulse rounded-full bg-sinal" aria-hidden />
      {lendo}
    </p>
  ) : null
}
