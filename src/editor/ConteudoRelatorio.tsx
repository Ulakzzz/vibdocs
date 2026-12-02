// "Conteúdo do relatório": liga e desliga cada parte (vale para a prévia, o PDF e o Word).
import { SECOES, secaoLigada, type IdSecao } from '../lib/secoes'
import type { Relatorio } from '../lib/relatorio'

type Atualizar = (f: (r: Relatorio) => Relatorio) => void

export function ConteudoRelatorio({ r, atualizar }: { r: Relatorio; atualizar: Atualizar }) {
  const mudar = (id: IdSecao, v: boolean) => atualizar((x) => ({ ...x, secoes: { ...x.secoes, [id]: v } }))
  const grupos = ['Relatório', 'Página da anomalia'] as const
  return (
    <section className="conteudo-rel" aria-labelledby="conteudo-rel-tit">
      <h3 id="conteudo-rel-tit" className="titulo text-base">
        Conteúdo do relatório
      </h3>
      <p className="mb-2 text-xs text-cinza">Desmarque o que não deve sair. A numeração dos títulos se ajusta sozinha.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {grupos.map((g) => (
          <fieldset key={g}>
            <legend className="mb-1 text-xs font-semibold tracking-wide uppercase">{g}</legend>
            {SECOES.filter((s) => s.grupo === g).map((s) => (
              <label key={s.id} className="flex items-center gap-2 py-0.5 text-sm">
                <input type="checkbox" checked={secaoLigada(r, s.id)} onChange={(e) => mudar(s.id, e.target.checked)} />
                {s.nome}
                {s.id === 'capa' && <small className="text-cinza">(no Word com modelo, a capa do modelo sempre vai)</small>}
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      <fieldset className="mt-4" disabled={!secaoLigada(r, 'gut')}>
        <legend className="mb-1 text-xs font-semibold tracking-wide uppercase">Onde o GUT aparece</legend>
        {(
          [
            ['quadro', 'Abaixo do quadro de alarme (um GUT por linha)'],
            ['situacao', 'Abaixo de cada modo de falha, na situação observada'],
          ] as const
        ).map(([v, nome]) => (
          <label key={v} className="flex items-center gap-2 py-0.5 text-sm">
            <input type="radio" name="gut-posicao" checked={(r.gutPosicao ?? 'quadro') === v} onChange={() => atualizar((x) => ({ ...x, gutPosicao: v }))} />
            {nome}
          </label>
        ))}
      </fieldset>
    </section>
  )
}
