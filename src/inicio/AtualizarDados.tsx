// "Atualizar dados": abre a página dos fluxos do Power Automate (cópia de bancos e planilhas) para rodar na hora.
// Os links ficam em VibDocs/config/fluxos.json (Cadastros › Fluxos). Só para o administrador (dono dos fluxos).
import { useEffect, useRef, useState } from 'react'
import { useConfig } from '../lib/config'
import type { Fluxo } from '../lib/fluxos'

export function AtualizarDados() {
  const fluxos = useConfig<Fluxo[]>('fluxos') ?? []
  const [aberto, setAberto] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!aberto) return
    const fora = (e: MouseEvent) => !caixa.current?.contains(e.target as Node) && setAberto(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    document.addEventListener('mousedown', fora)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', fora)
      document.removeEventListener('keydown', esc)
    }
  }, [aberto])

  return (
    <div className="atualizar-dados" ref={caixa}>
      <button type="button" className="bt bt-sec" aria-expanded={aberto} onClick={() => setAberto((v) => !v)}>
        Atualizar dados
      </button>
      {aberto && (
        <div className="atualizar-dados-menu" role="dialog" aria-label="Fluxos de atualização">
          {fluxos.length ? (
            <>
              <p className="mb-2 text-xs text-cinza">Abre o fluxo no Power Automate: clique em “Executar” lá. Em poucos minutos os bancos e as planilhas ficam iguais aos das usinas.</p>
              <ul className="space-y-1">
                {fluxos.map((f) => (
                  <li key={f.url}>
                    <a href={f.url} target="_blank" rel="noopener noreferrer" className="atualizar-dados-link">
                      {f.nome} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm">Nenhum fluxo cadastrado. Cole os links dos fluxos em Cadastros › Fluxos.</p>
          )}
        </div>
      )}
    </div>
  )
}
