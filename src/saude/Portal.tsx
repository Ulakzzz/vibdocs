// Portal do cliente (só leitura): índice de saúde de cada usina, evolução dos últimos meses, equipamentos que
// precisam de atenção com o diagnóstico e a recomendação do último relatório emitido (e o prazo do GUT), resultados
// das outras técnicas e a lista de relatórios emitidos. Quem tem o papel "Cliente" entra direto aqui.
import { useEffect, useMemo, useState } from 'react'
import { useConfig } from '../lib/config'
import { calcularGut, conclusaoDesejada, gutPrincipal } from '../lib/gut'
import type { CriteriosGut } from '../lib/gutCriterios'
import { mesCurto } from '../lib/historico'
import { relatoriosDoMes, siglasComRascunho } from '../lib/rascunho'
import { juntar, type Relatorio } from '../lib/relatorio'
import { condicao, criteriosCompletos, NOME_COND, TECNICAS, type CriteriosSaude, type EquipSaude } from '../lib/saude'
import { calcularSaude, lerDadosSaude, type DadosSaude } from '../lib/saudeDados'
import { Carregando } from '../ui/Contador'
import { ChipCond, COR_FAIXA, Evolucao, fmtIndice, Medidor, SeloFaixa } from './comum'

interface Emitidos {
  lista: Relatorio[] // mais novos primeiro
  porTag: Map<string, Relatorio> // último relatório emitido com página de anomalia da TAG
}

async function lerEmitidos(raiz: FileSystemDirectoryHandle, usina: string, meses: string[]): Promise<Emitidos> {
  const lista: Relatorio[] = []
  for (const m of [...meses].reverse()) {
    const rels = await relatoriosDoMes(raiz, usina, m, await siglasComRascunho(raiz, usina, m))
    for (const r of Object.values(rels)) if (r !== 'erro' && r.status === 'emitido') lista.push(r)
  }
  const porTag = new Map<string, Relatorio>()
  for (const r of lista) for (const tag of Object.keys(r.anomalias)) if (!porTag.has(tag)) porTag.set(tag, r)
  return { lista, porTag }
}

export function Portal(p: { raiz?: FileSystemDirectoryHandle; usinas: string[]; nome: string; abrir: (r: Relatorio) => void }) {
  const cfg = useConfig<CriteriosSaude>('saude-criterios')
  const gutCrit = useConfig<CriteriosGut>('gut-criterios')
  const criterios = useMemo(() => criteriosCompletos(cfg), [cfg])
  const [dados, setDados] = useState<Record<string, DadosSaude | 'erro'>>({})
  const [usina, setUsina] = useState(p.usinas[0] ?? '')
  const [emitidos, setEmitidos] = useState<Record<string, Emitidos>>({})

  useEffect(() => {
    if (!p.raiz) return
    let vivo = true
    for (const u of p.usinas)
      lerDadosSaude(p.raiz, u)
        .then((d) => {
          if (!vivo) return
          setDados((x) => ({ ...x, [u]: d }))
          lerEmitidos(p.raiz!, u, d.meses).then((e) => vivo && setEmitidos((x) => ({ ...x, [u]: e })))
        })
        .catch(() => vivo && setDados((x) => ({ ...x, [u]: 'erro' })))
    return () => {
      vivo = false
    }
  }, [p.raiz, p.usinas])
  useEffect(() => {
    if (!p.usinas.includes(usina)) setUsina(p.usinas[0] ?? '')
  }, [p.usinas, usina])

  const saude = useMemo(
    () => Object.fromEntries(Object.entries(dados).map(([u, d]) => [u, d === 'erro' ? 'erro' : calcularSaude(d, criterios)] as const)),
    [dados, criterios],
  )

  if (!p.raiz) return <div className="p-10 text-sm text-cinza">O portal lê os dados da pasta do SharePoint.</div>
  if (!p.usinas.length) return <div className="p-10 text-sm text-cinza">Nenhuma usina liberada para a sua conta. Peça ao administrador.</div>

  const s = saude[usina]
  const ultimo = s && s !== 'erro' ? s.meses.at(-1) : undefined
  const lista = s && s !== 'erro' && ultimo ? s.porMes[ultimo] : []
  const atencao = lista.filter((e) => e.faixa === 'critico' || e.faixa === 'atencao').sort((a, b) => (a.indice ?? 0) - (b.indice ?? 0))
  const em = emitidos[usina]
  const primeiroNome = p.nome.split(' ')[0]

  return (
    <div className="portal-cliente mx-auto w-full max-w-7xl space-y-5 px-6 pt-8 pb-16 lg:px-10">
      <header>
        <p className="text-sm text-cinza">Portal do cliente</p>
        <h1 className="titulo-grande mt-1 text-3xl">Olá, {primeiroNome}. Esta é a saúde dos seus ativos.</h1>
        <p className="mt-2 max-w-3xl text-sm text-grafite">
          O índice (0 a 100) junta vibração, termografia, análise de óleo, ultrassom e análise elétrica, com pesos por tipo de equipamento e a
          criticidade de cada um. ≥ {criterios.faixas.bom} Bom · {criterios.faixas.atencao}–{criterios.faixas.bom - 1} Atenção · abaixo de{' '}
          {criterios.faixas.atencao} Crítico.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="tablist" aria-label="Usinas">
        {p.usinas.map((u) => {
          const x = saude[u]
          const m = x && x !== 'erro' ? x.meses.at(-1) : undefined
          const l = x && x !== 'erro' && m ? x.porMes[m] : []
          return (
            <button
              key={u}
              role="tab"
              aria-selected={u === usina}
              className={`cartao-portal painel flex items-center gap-4 p-4 text-left ${u === usina ? 'ativo' : ''}`}
              onClick={() => setUsina(u)}
              data-usina={u}
            >
              {x === undefined ? (
                <span className="text-sm text-cinza">Lendo {u}…</span>
              ) : x === 'erro' ? (
                <span className="text-sm text-cinza">{u}: não foi possível ler</span>
              ) : (
                <>
                  <Medidor indice={m ? x.indicePorMes[m] : undefined} faixas={criterios.faixas} tamanho={120} rotulo={`Índice de ${u}`} />
                  <span className="min-w-0">
                    <span className="titulo block text-lg">{u}</span>
                    <span className="block text-xs text-cinza">{m ? mesCurto(m) : ''} · {l.length} equipamentos</span>
                    <span className="mt-1 flex flex-wrap gap-2 text-xs">
                      <span style={{ color: COR_FAIXA.critico }}>{l.filter((e) => e.faixa === 'critico').length} críticos</span>
                      <span style={{ color: COR_FAIXA.atencao }}>{l.filter((e) => e.faixa === 'atencao').length} em atenção</span>
                    </span>
                  </span>
                </>
              )}
            </button>
          )
        })}
      </div>

      {!s ? (
        <Carregando texto={`Lendo ${usina}…`} />
      ) : s === 'erro' ? null : (
        <>
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <div className="painel p-4">
              <div className="text-sm font-semibold">Evolução do índice — {usina}</div>
              <div className="mt-3">
                <Evolucao meses={s.meses} valores={s.indicePorMes} faixas={criterios.faixas} altura="h-40" />
              </div>
            </div>
            <div className="painel p-4">
              <div className="text-sm font-semibold">Distribuição dos equipamentos ({ultimo ? mesCurto(ultimo) : ''})</div>
              <Distribuicao lista={lista} />
              <p className="mt-3 text-xs text-cinza">
                Técnicas medidas no período:{' '}
                {TECNICAS.filter((t) => lista.some((e) => e.medidas[t.id]))
                  .map((t) => t.nome)
                  .join(', ')}
                .
              </p>
            </div>
          </div>

          <section className="painel" aria-label="Equipamentos que precisam de atenção">
            <div className="border-b border-linha px-4 py-3">
              <h2 className="titulo text-lg">Equipamentos que precisam de atenção</h2>
              <p className="text-xs text-cinza">Do menor índice para o maior, com o diagnóstico e a recomendação do último relatório emitido.</p>
            </div>
            <ul className="divide-y divide-[var(--t-linha)]">
              {atencao.map((e) => (
                <ItemAtencao key={e.tag} e={e} r={em?.porTag.get(e.tag)} registro={ultimo ? s.registros[ultimo]?.[e.tag] : undefined} gutCrit={gutCrit} abrir={p.abrir} />
              ))}
              {!atencao.length && <li className="px-4 py-6 text-sm text-cinza">Nenhum equipamento em atenção ou crítico. 👍</li>}
            </ul>
          </section>

          <section className="painel" aria-label="Relatórios emitidos">
            <div className="border-b border-linha px-4 py-3">
              <h2 className="titulo text-lg">Relatórios emitidos</h2>
            </div>
            {!em ? (
              <div className="p-4 text-sm text-cinza">Lendo relatórios…</div>
            ) : (
              <ul className="relatorios-emitidos divide-y divide-[var(--t-linha)] text-sm">
                {em.lista.map((r) => (
                  <li key={`${r.mesReferencia}${r.sigla}`} className="flex flex-wrap items-center gap-3 px-4 py-2">
                    <span className="w-16 text-cinza">{mesCurto(r.mesReferencia)}</span>
                    <b className="w-40">{r.codigo}</b>
                    <span className="flex-1">{r.areaTitulo || r.sigla}</span>
                    <span className="text-cinza">{Object.keys(r.anomalias).length} anomalias</span>
                    <button className="bt" onClick={() => p.abrir(r)} aria-label={`Ver o relatório ${r.codigo}`}>
                      Ver relatório
                    </button>
                  </li>
                ))}
                {!em.lista.length && <li className="px-4 py-4 text-cinza">Nenhum relatório emitido nos últimos meses.</li>}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function Distribuicao({ lista }: { lista: EquipSaude[] }) {
  const n = { bom: 0, atencao: 0, critico: 0, sem: 0 }
  for (const e of lista) n[e.faixa ?? 'sem']++
  const total = Math.max(1, lista.length)
  return (
    <>
      <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-black/5" aria-hidden>
        {(['bom', 'atencao', 'critico'] as const).map((f) => (n[f] ? <div key={f} style={{ width: `${(n[f] / total) * 100}%`, background: COR_FAIXA[f] }} /> : null))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-4 text-sm">
        {(['bom', 'atencao', 'critico'] as const).map((f) => (
          <li key={f} className="flex items-center gap-2">
            <SeloFaixa f={f} /> <b className="tabular-nums">{n[f]}</b>
          </li>
        ))}
        {n.sem > 0 && <li className="text-cinza">sem medição: {n.sem}</li>}
      </ul>
    </>
  )
}

function ItemAtencao(p: {
  e: EquipSaude
  r?: Relatorio
  registro?: Partial<Record<string, { cond: 1 | 2 | 3 | 4; obs?: string }>>
  gutCrit?: CriteriosGut
  abrir: (r: Relatorio) => void
}) {
  const { e, r } = p
  const a = r?.anomalias[e.tag]
  const g = a ? gutPrincipal(a, p.gutCrit) : undefined
  const res = g ? calcularGut(g, p.gutCrit) : undefined
  const prazo = r && a ? conclusaoDesejada(r, a, p.gutCrit) : undefined
  const outras = TECNICAS.filter((t) => t.id !== 'vibracao' && (condicao(p.registro?.[t.id]?.cond) ?? 0) >= 2)
  return (
    <li className="item-atencao grid gap-3 px-4 py-3 md:grid-cols-[14rem_minmax(0,1fr)_auto]" data-tag={e.tag}>
      <div>
        <div className="flex items-center gap-2">
          <b className="text-2xl tabular-nums" style={{ color: e.faixa ? COR_FAIXA[e.faixa] : undefined }}>
            {fmtIndice(e.indice)}
          </b>
          {e.faixa && <SeloFaixa f={e.faixa} />}
        </div>
        <div className="font-semibold">{e.nome}</div>
        <div className="text-xs text-cinza">
          {e.tag} · {e.tipo.nome} · crit. {e.criticidade}
        </div>
        <div className="mt-1 flex gap-1">
          {TECNICAS.map((t) => (e.medidas[t.id] ? <span key={t.id} title={`${t.nome}: ${NOME_COND[e.medidas[t.id]!]}`} className="inline-flex items-center gap-0.5 text-[10px] text-cinza">{t.curto}<ChipCond c={e.medidas[t.id]} /></span> : null))}
        </div>
      </div>
      <div className="text-sm">
        {a ? (
          <>
            {a.eixos.map((x) => (
              <p key={x.id} className="mb-1">
                <b>{x.nome}:</b> {juntar(x.situacaoPadrao, x.situacaoTecnico)}
                <br />
                <span className="text-grafite">
                  <b>Recomendação:</b> {juntar(x.recomendacaoPadrao, x.recomendacaoTecnico)}
                </span>
              </p>
            ))}
          </>
        ) : (
          <p className="text-cinza">Sem página de anomalia de vibração no último relatório emitido.</p>
        )}
        {outras.map((t) => (
          <p key={t.id} className="mb-1">
            <b>{t.nome}:</b> {NOME_COND[p.registro![t.id]!.cond]}
            {p.registro![t.id]!.obs ? ` — ${p.registro![t.id]!.obs}` : ''}
          </p>
        ))}
      </div>
      <div className="flex flex-col items-start gap-1 text-sm md:items-end">
        {res && <span className="font-semibold">GUT {res.valor} · {res.prioridade}</span>}
        {prazo && <span className="text-cinza">Prazo: {prazo.toLocaleDateString('pt-BR')}</span>}
        {r && (
          <button className="bt mt-1" onClick={() => p.abrir(r)}>
            Ver relatório {r.codigo}
          </button>
        )}
      </div>
    </li>
  )
}
