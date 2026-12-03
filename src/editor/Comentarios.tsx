// Gaveta de comentários do revisor: o revisor (ou administrador) comenta o relatório ou uma anomalia enquanto ele
// está "Em revisão"; o técnico responde e marca como resolvido. Tudo vai para a pasta do relatório no SharePoint.
import { useState } from 'react'
import { abertos, comentar, reabrir, resolver, responder, type Fio } from '../lib/comentarios'
import type { Relatorio } from '../lib/relatorio'
import { btn, btnMini, btnPri } from './campos'
import { avisar } from '../ui/Avisos'

const quando = (s: string) => new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })

export function Comentarios(p: {
  r: Relatorio
  raiz?: FileSystemDirectoryHandle
  fios: Fio[]
  /** revisor/administrador com o relatório em revisão */
  podeComentar: boolean
  /** quem edita o relatório (responde e resolve) */
  podeResponder: boolean
  autor: string
  alvoInicial?: string
  recarregar: () => void
  fechar: () => void
}) {
  const alvos: [string, string][] = [['relatorio', 'Relatório inteiro'], ...Object.keys(p.r.anomalias).map((t) => [t, `Anomalia ${t}`] as [string, string])]
  const [alvo, setAlvo] = useState(p.alvoInicial ?? 'relatorio')
  const [texto, setTexto] = useState('')
  const [mostrarResolvidos, setMostrarResolvidos] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const fazer = async (f: () => Promise<unknown>) => {
    if (!p.raiz) return avisar('Comentários precisam da pasta do SharePoint aberta.', 'erro')
    setOcupado(true)
    try {
      await f()
      p.recarregar()
    } catch (e) {
      avisar(`Não consegui gravar: ${e instanceof Error ? e.message : e}`, 'erro')
    } finally {
      setOcupado(false)
    }
  }
  const lista = p.fios.filter((f) => mostrarResolvidos || !f.resolvido)
  const nAbertos = abertos(p.fios).length
  const nomeAlvo = (a: string) => (a === 'relatorio' ? 'Relatório' : `${a} · ${p.r.equipamentos.find((e) => e.local === a)?.descricao ?? ''}`)

  return (
    <aside className="gaveta-comentarios" role="dialog" aria-label="Comentários do revisor">
      <div className="flex items-center justify-between gap-2 border-b border-linha px-4 py-3">
        <h2 className="titulo text-base">
          Comentários <span className="text-sm text-cinza">({nAbertos} aberto{nAbertos === 1 ? '' : 's'})</span>
        </h2>
        <button className="text-cinza hover:text-texto" onClick={p.fechar} aria-label="Fechar comentários">
          ✕
        </button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-auto px-4 py-3">
        {!lista.length && <p className="text-sm text-cinza">{p.fios.length ? 'Todos os comentários estão resolvidos.' : 'Nenhum comentário neste relatório.'}</p>}
        {lista.map((f) => (
          <Fio key={f.c.id} f={f} nomeAlvo={nomeAlvo(f.c.alvo)} podeResponder={p.podeResponder || p.podeComentar} ocupado={ocupado}
            responder={(t) => fazer(() => responder(p.raiz!, p.r, f.c.id, t, p.autor))}
            resolver={() => fazer(() => resolver(p.raiz!, p.r, f.c.id, p.autor))}
            reabrir={() => fazer(() => reabrir(p.raiz!, p.r, f.c.id))}
          />
        ))}
        {p.fios.some((f) => f.resolvido) && (
          <label className="flex items-center gap-1 text-xs text-cinza">
            <input type="checkbox" checked={mostrarResolvidos} onChange={(e) => setMostrarResolvidos(e.target.checked)} />
            mostrar resolvidos
          </label>
        )}
      </div>
      <div className="border-t border-linha px-4 py-3">
        {p.podeComentar ? (
          <div className="space-y-2">
            <select className="campo w-full" value={alvo} onChange={(e) => setAlvo(e.target.value)} aria-label="Comentar sobre">
              {alvos.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
            <textarea className="campo min-h-20 w-full" placeholder="Escreva o comentário para o técnico…" value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Novo comentário" />
            <button
              className={btnPri}
              disabled={!texto.trim() || ocupado}
              onClick={() =>
                void fazer(async () => {
                  await comentar(p.raiz!, p.r, alvo, texto, p.autor)
                  setTexto('')
                })
              }
            >
              Comentar
            </button>
          </div>
        ) : (
          <p className="text-xs text-cinza">
            {p.r.status === 'revisao' ? 'Só o revisor ou o administrador abre comentários; você pode responder e marcar como resolvido.' : 'Novos comentários são abertos com o relatório “Em revisão”.'}
          </p>
        )}
      </div>
    </aside>
  )
}

function Fio(p: { f: Fio; nomeAlvo: string; podeResponder: boolean; ocupado: boolean; responder: (t: string) => Promise<void> | void; resolver: () => void; reabrir: () => void }) {
  const [t, setT] = useState('')
  const { c } = p.f
  return (
    <div className={`fio-comentario ${p.f.resolvido ? 'resolvido' : ''}`} data-comentario={c.id} data-alvo={c.alvo}>
      <p className="text-[11px] font-semibold tracking-wide text-cinza uppercase">{p.nomeAlvo}</p>
      <p className="mt-1 text-sm whitespace-pre-wrap">{c.texto}</p>
      <p className="text-xs text-cinza">
        {c.autor} · {quando(c.em)}
      </p>
      {p.f.respostas.map((r) => (
        <div key={r.id} className="resposta-comentario">
          <p className="text-sm whitespace-pre-wrap">{r.texto}</p>
          <p className="text-xs text-cinza">
            {r.autor} · {quando(r.em)}
          </p>
        </div>
      ))}
      {p.f.resolvido ? (
        <p className="mt-2 flex items-center gap-2 text-xs text-cinza">
          ✓ resolvido por {p.f.resolvido.autor} em {quando(p.f.resolvido.em)}
          {p.podeResponder && (
            <button className={btnMini} disabled={p.ocupado} onClick={p.reabrir}>
              Reabrir
            </button>
          )}
        </p>
      ) : (
        p.podeResponder && (
          <div className="mt-2 flex flex-wrap gap-2">
            <input className="campo min-w-40 flex-1" placeholder="Responder…" value={t} onChange={(e) => setT(e.target.value)} aria-label="Resposta" />
            <button
              className={btn}
              disabled={!t.trim() || p.ocupado}
              onClick={async () => {
                await p.responder(t)
                setT('')
              }}
            >
              Responder
            </button>
            <button className={btnMini} disabled={p.ocupado} onClick={p.resolver}>
              Resolvido
            </button>
          </div>
        )
      )}
    </div>
  )
}
