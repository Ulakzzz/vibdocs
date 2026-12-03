// Linha do tempo do equipamento: um ponto por mês com rascunho da área (condição, GUT principal, modo de falha,
// código). Clicar no mês abre aquele relatório. O mês do relatório aberto vem da memória (valores ainda não salvos).
import { useEffect, useState } from 'react'
import type { Cadastro } from '../lib/cadastro'
import { CONDICOES } from '../lib/condicao'
import { useConfig } from '../lib/config'
import type { CriteriosGut } from '../lib/gutCriterios'
import { pontosDoEquipamento } from '../lib/linhaDoTempo'
import { relatoriosDaArea } from '../lib/rascunho'
import { STATUS_RELATORIO, type Relatorio } from '../lib/relatorio'
import { Carregando } from '../ui/Contador'
import { btnMini } from './campos'

const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const nomeMes = (mesRef: string) => `${MESES[Number(mesRef.slice(5, 7)) - 1] ?? ''} ${mesRef.slice(0, 4)}`

export function LinhaDoTempo(p: { tag: string; r: Relatorio; raiz?: FileSystemDirectoryHandle; abrir: (r: Relatorio) => void; fechar: () => void }) {
  const { tag, r, raiz } = p
  const criterios = useConfig<CriteriosGut>('gut-criterios')
  const nota = useConfig<Cadastro>('cadastro-equipamentos')?.[tag]?.nota
  const [lidos, setLidos] = useState<{ chave: string; rels: Relatorio[]; erro?: string }>()
  const chave = `${r.usina}|${r.sigla}`
  useEffect(() => {
    let vivo = true
    relatoriosDaArea(raiz, r.usina, r.sigla).then(
      (rels) => vivo && setLidos({ chave, rels }),
      (e) => vivo && setLidos({ chave, rels: [], erro: (e as Error).message }),
    )
    return () => {
      vivo = false
    }
  }, [raiz, r.usina, r.sigla, chave])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && p.fechar()
    addEventListener('keydown', esc)
    return () => removeEventListener('keydown', esc)
  }, [p])

  const pronto = lidos?.chave === chave
  const pontos = pronto ? pontosDoEquipamento([...lidos.rels.filter((x) => x.mesReferencia !== r.mesReferencia), r], tag, criterios) : []
  const descricao = r.equipamentos.find((e) => e.local === tag)?.descricao

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-6 backdrop-blur-[2px]" onMouseDown={p.fechar}>
      <section
        className="linha-tempo surgir max-h-full w-full max-w-4xl overflow-auto rounded-[18px] border border-linha bg-elevada shadow-[var(--t-sombra)]"
        role="dialog"
        aria-label={`Linha do tempo de ${tag}`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-linha px-5 py-3">
          <div className="min-w-0">
            <h2 className="titulo text-lg">Linha do tempo · {tag}</h2>
            {descricao && <div className="truncate text-xs text-cinza">{descricao}</div>}
          </div>
          <button className={btnMini} onClick={p.fechar}>
            fechar
          </button>
        </div>
        <div className="space-y-4 p-5">
          {nota && (
            <div className="nota-equip text-sm">
              <span className="nota-equip-rot">Nota do equipamento</span> {nota}
            </div>
          )}
          {!pronto ? (
            <Carregando texto={`Lendo os relatórios de ${r.sigla}…`} />
          ) : !pontos.length ? (
            <p className="text-sm text-cinza">Nenhum relatório com {tag} encontrado.</p>
          ) : (
            <ol className="linha-tempo-pontos">
              {pontos.map((pt) => {
                const k = CONDICOES[pt.condicao]
                const esteMes = pt.mesRef === r.mesReferencia
                return (
                  <li key={pt.mesRef} data-mes={pt.mesRef} data-condicao={pt.condicao} className={esteMes ? 'atual' : ''}>
                    <span className="lt-ponto" style={{ background: k?.cor ?? 'transparent' }} aria-hidden />
                    <div className="lt-mes">{nomeMes(pt.mesRef)}</div>
                    <div className="lt-cond">{pt.condicao ? `${pt.condicao} · ${k?.nome ?? ''}` : 'A analisar'}</div>
                    {pt.gut !== undefined && (
                      <div className="lt-gut">
                        GUT {String(pt.gut).replace('.', ',')} · {pt.modo}
                      </div>
                    )}
                    <div className="lt-codigo">
                      {pt.codigo} · {STATUS_RELATORIO[pt.status]?.nome ?? pt.status}
                    </div>
                    {esteMes ? (
                      <span className="lt-este">este relatório</span>
                    ) : (
                      <button type="button" className="bt bt-sec bt-mini" aria-label={`Abrir o relatório de ${nomeMes(pt.mesRef)}`} onClick={() => p.abrir(pt.rel)}>
                        Abrir
                      </button>
                    )}
                  </li>
                )
              })}
            </ol>
          )}
          {lidos?.erro && <p className="text-xs text-amber-700">Parte dos meses não pôde ser lida: {lidos.erro}</p>}
        </div>
      </section>
    </div>
  )
}
