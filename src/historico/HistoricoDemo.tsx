// Aba Histórico na demonstração: uma versão FICTÍCIA do histórico preditivo, montada aqui mesmo (sem o site real).
// Busca por TAG, equipamento ou diagnóstico; filtros por unidade, ano, técnica e situação; e, ao escolher um
// equipamento, a linha do tempo de todas as técnicas com as recomendações de cada relatório.
import { useMemo, useState } from 'react'
import { usinasLiberadas } from '../lib/acesso'
import { CONDICOES } from '../lib/condicao'
import { filtrarHistorico, historicoDemo, NOME_TECNICA_HIST, type FiltroHist, type RegistroDemo } from '../lib/historicoDemo'
import { hojeISO } from '../lib/relatorio'
import { NOME_COND, TECNICAS, type Tecnica } from '../lib/saude'
import { ChipCond } from '../saude/comum'

const LIMITE = 150
const dataBR = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`

export function HistoricoDemo() {
  const hoje = hojeISO()
  const todos = useMemo(() => historicoDemo(hoje), [hoje])
  const unidades = usinasLiberadas([...new Set(todos.map((r) => r.unidade))])
  const regs = useMemo(() => todos.filter((r) => unidades.includes(r.unidade)), [todos, unidades.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const anos = [...new Set(regs.map((r) => r.data.slice(0, 4)))].sort().reverse()
  const [f, setF] = useState<FiltroHist>({ soAnomalias: true })
  const [tag, setTag] = useState<string>()
  const achados = useMemo(() => filtrarHistorico(regs, f), [regs, f])
  const doEquip = useMemo(() => (tag ? regs.filter((r) => r.tag === tag) : []), [regs, tag])
  const mudar = (d: Partial<FiltroHist>) => setF((x) => ({ ...x, ...d }))

  return (
    <div className="flex h-full min-h-0 flex-col" data-historico-demo>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha px-6 py-2">
        <h1 className="titulo text-base">
          Histórico preditivo <span className="selo-ficticio">dados fictícios da demonstração</span>
        </h1>
        <span className="text-xs text-cinza">
          {regs.length} relatórios de {new Set(regs.map((r) => r.tag)).size} equipamentos · vibração, termografia, óleo e ultrassom desde 2022
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-b border-linha px-6 py-2">
        <input className="campo min-w-64 flex-1" placeholder="Buscar TAG, equipamento, área ou diagnóstico…" value={f.texto ?? ''} onChange={(e) => mudar({ texto: e.target.value })} aria-label="Buscar no histórico" />
        <select className="campo w-auto" value={f.unidade ?? ''} onChange={(e) => mudar({ unidade: e.target.value })} aria-label="Unidade">
          <option value="">Todas as unidades</option>
          {unidades.map((u) => (
            <option key={u}>{u}</option>
          ))}
        </select>
        <select className="campo w-auto" value={f.ano ?? ''} onChange={(e) => mudar({ ano: e.target.value })} aria-label="Ano">
          <option value="">Todos os anos</option>
          {anos.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <select className="campo w-auto" value={f.tecnica ?? ''} onChange={(e) => mudar({ tecnica: e.target.value as Tecnica | '' })} aria-label="Técnica">
          <option value="">Todas as técnicas</option>
          {TECNICAS.map((x) => x.id).filter((t) => t !== 'eletrica').map((t) => (
            <option key={t} value={t}>
              {NOME_TECNICA_HIST[t]}
            </option>
          ))}
        </select>
        <select className="campo w-auto" value={f.situacao ?? ''} onChange={(e) => mudar({ situacao: e.target.value })} aria-label="Situação">
          <option value="">Qualquer situação</option>
          {['Aberta', 'Em acompanhamento', 'Corrigida'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-sm">
          <input type="checkbox" checked={!!f.soAnomalias} onChange={(e) => mudar({ soAnomalias: e.target.checked })} />
          só anomalias
        </label>
      </div>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1 overflow-auto px-6 py-3">
          <p className="mb-2 text-xs text-cinza" aria-live="polite">
            {achados.length > LIMITE ? `Mostrando ${LIMITE} de ${achados.length} relatórios (refine a busca).` : `${achados.length} relatório(s).`}
          </p>
          <table className="tabela-historico w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-cinza">
                <th>Data</th>
                <th>Unidade · área</th>
                <th>TAG</th>
                <th>Equipamento</th>
                <th>Técnica</th>
                <th>Cond.</th>
                <th>Diagnóstico</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {achados.slice(0, LIMITE).map((r, i) => (
                <tr key={`${r.tag}-${r.tecnica}-${r.data}-${i}`} data-tag={r.tag} className={r.tag === tag ? 'ativo' : ''} onClick={() => setTag(r.tag)} tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setTag(r.tag)}>
                  <td className="whitespace-nowrap tabular-nums">{dataBR(r.data)}</td>
                  <td className="whitespace-nowrap">
                    {r.unidade} · {r.area}
                  </td>
                  <td className="font-mono text-xs whitespace-nowrap">{r.tag}</td>
                  <td>{r.equipamento}</td>
                  <td className="whitespace-nowrap">{NOME_TECNICA_HIST[r.tecnica]}</td>
                  <td>
                    <ChipCond c={r.cond} />
                  </td>
                  <td>
                    {r.diagnostico}
                    {r.reincidente && <span className="selo-reincidente">reincidente</span>}
                  </td>
                  <td className="whitespace-nowrap">{r.situacao}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {tag && doEquip.length > 0 && <Equipamento regs={doEquip} hoje={hoje} fechar={() => setTag(undefined)} />}
      </div>
    </div>
  )
}

/** Painel do equipamento: linha do tempo por técnica (um ponto por relatório) e a lista com as recomendações. */
function Equipamento({ regs, hoje, fechar }: { regs: RegistroDemo[]; hoje: string; fechar: () => void }) {
  const r0 = regs[0]
  const inicio = new Date(2022, 0, 1).getTime()
  const fim = new Date(Number(hoje.slice(0, 4)), Number(hoje.slice(5, 7)), 1).getTime() // fim do mês atual
  const pos = (d: string) => ((new Date(d).getTime() - inicio) / (fim - inicio)) * 100
  const tecnicas = TECNICAS.map((x) => x.id).filter((t) => regs.some((r) => r.tecnica === t))
  const anos = Array.from({ length: Number(hoje.slice(0, 4)) - 2021 }, (_, k) => 2022 + k)
  return (
    <aside className="painel-equip-hist w-[30rem] shrink-0 overflow-auto border-l border-linha px-5 py-4" aria-label={`Histórico de ${r0.tag}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-xs text-cinza">{r0.tag}</p>
          <h2 className="titulo text-xl">{r0.equipamento}</h2>
          <p className="text-sm text-cinza">
            {r0.unidade} · {r0.area} · criticidade {r0.criticidade}
          </p>
        </div>
        <button className="text-cinza hover:text-texto" onClick={fechar} aria-label="Fechar">
          ✕
        </button>
      </div>
      <div className="linha-tempo-hist mt-4">
        {tecnicas.map((t) => (
          <div key={t} className="faixa-tec" data-tecnica={t}>
            <span className="rot">{NOME_TECNICA_HIST[t]}</span>
            <div className="trilha">
              {anos.map((a) => (
                <span key={a} className="marca-ano" style={{ left: `${pos(`${a}-01-01`)}%` }} />
              ))}
              {regs
                .filter((r) => r.tecnica === t)
                .map((r) => (
                  <span
                    key={r.data}
                    className="ponto"
                    style={{ left: `${pos(r.data)}%`, background: CONDICOES[String(r.cond)].cor }}
                    title={`${dataBR(r.data)} · ${NOME_COND[r.cond]} · ${r.diagnostico}`}
                  />
                ))}
            </div>
          </div>
        ))}
        <div className="faixa-tec">
          <span className="rot" />
          <div className="trilha anos">
            {anos.map((a) => (
              <span key={a} className="ano" style={{ left: `${pos(`${a}-01-01`)}%` }}>
                {a}
              </span>
            ))}
          </div>
        </div>
      </div>
      <ol className="mt-4 space-y-3">
        {regs.map((r) => (
          <li key={`${r.tecnica}-${r.data}`} className="item-hist">
            <div className="flex items-center gap-2 text-xs text-cinza">
              <ChipCond c={r.cond} />
              <span className="tabular-nums">{dataBR(r.data)}</span>·<span>{NOME_TECNICA_HIST[r.tecnica]}</span>·<span>{r.situacao}</span>
              {r.reincidente && <span className="selo-reincidente">reincidente</span>}
            </div>
            <p className="mt-1 text-sm font-medium">{r.diagnostico}</p>
            {r.cond > 1 && <p className="text-sm text-grafite">Recomendação: {r.recomendacao}</p>}
            <p className="font-mono text-[11px] text-cinza">{r.relatorio}</p>
          </li>
        ))}
      </ol>
    </aside>
  )
}
