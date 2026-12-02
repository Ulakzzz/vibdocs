// Rostos empilhados de quem está online (iniciais coloridas); passar o mouse ou focar mostra onde cada um está.
import { corDoId, iniciais, textoPresenca, type Sinal } from '../lib/sinais'

export function Rostos({ pessoas, max = 3, className = '' }: { pessoas: Sinal[]; max?: number; className?: string }) {
  if (!pessoas.length) return null
  const agora = Date.now()
  const vis = pessoas.slice(0, max)
  const resto = pessoas.length - vis.length
  return (
    <span className={`rostos ${className}`} tabIndex={0} role="group" aria-label={`${pessoas.length} online`} onClick={(e) => e.stopPropagation()}>
      {vis.map((s) => (
        <span key={s.id} className="rosto" style={{ background: corDoId(s.id) }} aria-hidden>
          {iniciais(s.nome)}
        </span>
      ))}
      {resto > 0 && (
        <span className="rosto rosto-mais" aria-hidden>
          +{resto}
        </span>
      )}
      <span className="rostos-balao" role="tooltip">
        {pessoas.map((s) => (
          <span key={s.id} className="block">
            {textoPresenca(s, agora)}
          </span>
        ))}
      </span>
    </span>
  )
}
