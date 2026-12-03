// Tela "Saúde dos ativos" (técnicos e administrador): índice global por usina, tabela por equipamento com a condição
// de cada técnica no mês (vibração vem da planilha; as outras são lançadas aqui), tipo e criticidade de cada TAG,
// e os critérios (pesos por tipo de equipamento e faixas), que o administrador ajusta.
import { useEffect, useMemo, useState } from 'react'
import { carregarConfig, lerConfig, salvarConfig, useConfig } from '../lib/config'
import { CRITICIDADE, type Criticidade } from '../lib/gut'
import { mesCurto } from '../lib/historico'
import { condicao, criteriosCompletos, CRITERIOS_PADRAO, lancarResultado, NOME_COND, NOME_FAIXA, TECNICAS, type Cond, type CriteriosSaude, type Faixa, type Tecnica } from '../lib/saude'
import { calcularSaude, lerDadosSaude, type DadosSaude } from '../lib/saudeDados'
import { hojeISO } from '../lib/relatorio'
import { avisar } from '../ui/Avisos'
import { Carregando } from '../ui/Contador'
import { btnMini } from '../editor/campos'
import { ChipCond, COR_FAIXA, Evolucao, fmtIndice, Medidor, SeloFaixa } from './comum'

export function TelaSaude(p: { raiz?: FileSystemDirectoryHandle; usinas: string[]; editor: boolean; admin: boolean; quem: string }) {
  const [usina, setUsina] = useState(p.usinas[0] ?? '')
  const [dados, setDados] = useState<{ usina: string; d?: DadosSaude; erro?: string }>()
  const [mes, setMes] = useState('')
  const [filtro, setFiltro] = useState<'todos' | Faixa>('todos')
  const [area, setArea] = useState('')
  const [verCriterios, setVerCriterios] = useState(false)
  const cfg = useConfig<CriteriosSaude>('saude-criterios')
  const criterios = useMemo(() => criteriosCompletos(cfg), [cfg])

  useEffect(() => {
    if (!p.raiz || !usina) return
    let vivo = true
    setDados({ usina })
    lerDadosSaude(p.raiz, usina)
      .then((d) => {
        if (!vivo) return
        setDados({ usina, d })
        setMes((m) => (d.meses.includes(m) ? m : (d.meses.at(-1) ?? '')))
      })
      .catch((e) => vivo && setDados({ usina, erro: (e as Error).message }))
    return () => {
      vivo = false
    }
  }, [p.raiz, usina])

  const s = useMemo(() => (dados?.d ? calcularSaude(dados.d, criterios) : undefined), [dados, criterios])

  if (!p.raiz)
    return (
      <Moldura>
        <div className="painel p-6 text-sm text-cinza">A saúde dos ativos lê as planilhas e os resultados da pasta do SharePoint. Conecte a pasta (ou abra a demonstração).</div>
      </Moldura>
    )

  const salvarCriterios = (c: CriteriosSaude) => salvarConfig('saude-criterios', c).catch((e) => avisar(`Não consegui salvar: ${(e as Error).message}`, 'erro'))
  /** pesos e faixas do editor: relê o arquivo antes (um colega pode ter mudado tipo/criticidade de TAGs) e só troca tipos e faixas */
  const salvarPesos = async (novo: CriteriosSaude, base: CriteriosSaude) => {
    const atual = criteriosCompletos((await carregarConfig<CriteriosSaude>('saude-criterios')) ?? lerConfig<CriteriosSaude>('saude-criterios'))
    const mexeram = JSON.stringify({ t: atual.tipos, f: atual.faixas }) !== JSON.stringify({ t: base.tipos, f: base.faixas })
    if (mexeram && !confirm('Outra pessoa mudou os pesos ou as faixas depois que você abriu. Gravar os seus por cima?')) return false
    try {
      await salvarConfig('saude-criterios', { ...atual, tipos: novo.tipos, faixas: novo.faixas })
      return true
    } catch (e) {
      avisar(`Não consegui salvar: ${(e as Error).message}`, 'erro')
      return false // a edição continua na tela
    }
  }
  const mudarEquip = (tag: string, parte: { tipo?: string; criticidade?: Criticidade }) => {
    const atual = criteriosCompletos(lerConfig<CriteriosSaude>('saude-criterios'))
    void salvarCriterios({ ...atual, equipamentos: { ...atual.equipamentos, [tag]: { ...(atual.equipamentos[tag] ?? {}), ...parte } } })
  }
  const lancar = async (tag: string, tec: Tecnica, c: string) => {
    if (!dados?.d || !p.raiz) return
    try {
      const u = usina
      const reg = await lancarResultado(p.raiz, u, mes, tag, tec, c ? { cond: Number(c) as Cond, data: hojeISO(), por: p.quem } : undefined)
      // trocou de usina enquanto gravava: não mexe nos dados da outra
      setDados((x) => (x?.usina === u && x.d ? { usina: u, d: { ...x.d, registros: { ...x.d.registros, [mes]: reg } } } : x))
    } catch (e) {
      avisar(`Não consegui gravar o resultado: ${(e as Error).message}`, 'erro')
    }
  }

  const lista = s && mes ? (s.porMes[mes] ?? []) : []
  const areas = s ? [...new Set(s.equipamentos.map((e) => e.area))] : []
  const areaDe = new Map(s?.equipamentos.map((e) => [e.tag, e.area]) ?? [])
  const visiveis = lista
    .filter((e) => (filtro === 'todos' ? true : e.faixa === filtro) && (!area || areaDe.get(e.tag) === area))
    .sort((a, b) => (a.indice ?? 101) - (b.indice ?? 101))
  const conta = (f: Faixa) => lista.filter((e) => e.faixa === f).length
  const registroMes = s?.registros[mes] ?? {}

  return (
    <Moldura>
      <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Usina">
        {p.usinas.map((u) => (
          <button key={u} role="tab" aria-selected={u === usina} className={`aba-usina ${u === usina ? 'ativo' : ''}`} onClick={() => setUsina(u)}>
            {u}
          </button>
        ))}
        <span className="ml-auto flex items-center gap-2 text-sm">
          {s && (
            <label className="flex items-center gap-2">
              Mês
              <select className="campo py-1" value={mes} onChange={(e) => setMes(e.target.value)} aria-label="Mês">
                {s.meses.map((m) => (
                  <option key={m} value={m}>
                    {mesCurto(m)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className={btnMini} aria-expanded={verCriterios} onClick={() => setVerCriterios((v) => !v)}>
            Critérios e pesos
          </button>
        </span>
      </div>

      {verCriterios && <Criterios c={criterios} admin={p.admin} salvar={salvarPesos} />}

      {!dados || dados.usina !== usina || (!dados.d && !dados.erro) ? (
        <Carregando texto={`Lendo planilhas e resultados de ${usina}…`} />
      ) : dados.erro ? (
        <div className="painel p-6 text-sm">Não consegui ler {usina}: {dados.erro}</div>
      ) : (
        s && (
          <>
            <div className="grid gap-4 lg:grid-cols-[auto_minmax(0,1fr)_auto]">
              <div className="painel flex flex-col items-center justify-center px-6 py-4">
                <div className="text-sm text-cinza">Índice global — {usina}</div>
                <Medidor indice={s.indicePorMes[mes]} faixas={criterios.faixas} />
              </div>
              <div className="painel p-4">
                <div className="text-sm font-semibold">Evolução do índice da usina</div>
                <div className="mt-2">
                  <Evolucao meses={s.meses} valores={s.indicePorMes} faixas={criterios.faixas} destaque={mes} />
                </div>
              </div>
              <div className="painel grid content-center gap-2 px-5 py-4 text-sm">
                {(['critico', 'atencao', 'bom'] as const).map((f) => (
                  <button key={f} className={`flex items-center justify-between gap-6 rounded-md px-2 py-1 text-left ${filtro === f ? 'bg-black/5' : ''}`} onClick={() => setFiltro(filtro === f ? 'todos' : f)} aria-pressed={filtro === f}>
                    <SeloFaixa f={f} />
                    <b className="tabular-nums" data-conta={f}>
                      {conta(f)}
                    </b>
                  </button>
                ))}
                <div className="text-xs text-cinza">clique para filtrar</div>
              </div>
            </div>

            <div className="painel overflow-x-auto">
              <div className="flex flex-wrap items-center gap-3 border-b border-linha px-4 py-2 text-sm">
                <b>Equipamentos de {mesCurto(mes)}</b>
                <select className="campo py-1 text-xs" value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área">
                  <option value="">Todas as áreas</option>
                  {areas.map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
                {filtro !== 'todos' && (
                  <button className={btnMini} onClick={() => setFiltro('todos')}>
                    Mostrar todos
                  </button>
                )}
                <span className="ml-auto text-xs text-cinza">
                  Vibração vem da planilha de controle. {p.editor ? 'Escolha a condição das outras técnicas na célula.' : ''} Técnica sem medição no mês usa a última dos 3 meses anteriores.
                </span>
              </div>
              <table className="tabela-saude w-full text-sm">
                <thead>
                  <tr className="border-b border-linha text-left text-xs text-cinza">
                    <th className="px-4 py-2 font-medium">Equipamento</th>
                    <th className="px-2 py-2 font-medium">Tipo</th>
                    <th className="px-2 py-2 font-medium" title="Criticidade SAP: pesa no índice da usina">
                      Crit.
                    </th>
                    {TECNICAS.map((t) => (
                      <th key={t.id} className="px-1 py-2 text-center font-medium" title={t.nome}>
                        {t.curto}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right font-medium">Índice</th>
                  </tr>
                </thead>
                <tbody>
                  {visiveis.map((e) => (
                    <tr key={e.tag} className="border-b border-linha last:border-0" data-tag={e.tag} data-faixa={e.faixa ?? ''}>
                      <td className="px-4 py-1.5">
                        <div className="font-semibold">{e.nome}</div>
                        <div className="text-xs text-cinza">
                          {e.tag} · {areaDe.get(e.tag)}
                        </div>
                      </td>
                      <td className="px-2 py-1.5">
                        <select className="campo py-0.5 text-xs" value={e.tipo.id} disabled={!p.editor} aria-label={`Tipo de ${e.tag}`} onChange={(ev) => mudarEquip(e.tag, { tipo: ev.target.value })}>
                          {criterios.tipos.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.nome}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-2 py-1.5">
                        <select className="campo py-0.5 text-xs" value={e.criticidade} disabled={!p.editor} aria-label={`Criticidade de ${e.tag}`} onChange={(ev) => mudarEquip(e.tag, { criticidade: ev.target.value as Criticidade })}>
                          {(Object.keys(CRITICIDADE) as Criticidade[]).map((c) => (
                            <option key={c}>{c}</option>
                          ))}
                        </select>
                      </td>
                      {TECNICAS.map((t) => {
                        const peso = e.tipo.pesos[t.id] ?? 0
                        const bruto = registroMes[e.tag]?.[t.id]
                        const doMes = bruto && condicao(bruto.cond) ? { ...bruto, cond: condicao(bruto.cond)! } : undefined
                        const c = e.medidas[t.id]
                        if (!peso) return <td key={t.id} className="px-1 py-1.5 text-center text-xs text-cinza/60" title={`${t.nome} não entra para ${e.tipo.nome}`}>·</td>
                        if (t.id === 'vibracao' || !p.editor)
                          return (
                            <td key={t.id} className="px-1 py-1.5 text-center" data-tecnica={t.id}>
                              <ChipCond c={c} titulo={doMes?.obs ? `${NOME_COND[doMes.cond]}: ${doMes.obs}` : undefined} />
                            </td>
                          )
                        return (
                          <td key={t.id} className="px-1 py-1.5 text-center" data-tecnica={t.id}>
                            <select
                              className="sel-cond"
                              value={doMes?.cond ?? ''}
                              aria-label={`${t.nome} de ${e.tag} em ${mesCurto(mes)}`}
                              title={doMes ? `${NOME_COND[doMes.cond]}${doMes.obs ? `: ${doMes.obs}` : ''}${doMes.por ? ` (${doMes.por})` : ''}` : c ? `sem medição no mês; vale a anterior (${NOME_COND[c]})` : 'sem medição'}
                              style={c ? { background: `color-mix(in srgb, ${['', '#00b050', '#ffff00', '#ffc000', '#ff0000'][c]} ${doMes ? 100 : 35}%, transparent)` } : undefined}
                              onChange={(ev) => void lancar(e.tag, t.id, ev.target.value)}
                            >
                              <option value="">{c && !doMes ? `(${c})` : '—'}</option>
                              {[1, 2, 3, 4].map((n) => (
                                <option key={n} value={n}>
                                  {n} {NOME_COND[n as Cond]}
                                </option>
                              ))}
                            </select>
                          </td>
                        )
                      })}
                      <td className="px-3 py-1.5 text-right">
                        <span className="font-bold tabular-nums" style={{ color: e.faixa ? COR_FAIXA[e.faixa] : undefined }} data-indice={e.indice ?? ''}>
                          {fmtIndice(e.indice)}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!visiveis.length && (
                    <tr>
                      <td colSpan={9} className="px-4 py-6 text-center text-cinza">
                        Nenhum equipamento neste filtro.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )
      )}
    </Moldura>
  )
}

function Moldura({ children }: { children: React.ReactNode }) {
  return (
    <div className="tela-saude mx-auto w-full max-w-7xl space-y-4 px-6 pt-8 pb-16 lg:px-10">
      <header>
        <p className="text-sm text-cinza">Saúde dos ativos</p>
        <h1 className="titulo-grande mt-1 text-3xl">Índice de saúde por equipamento e por usina</h1>
        <p className="mt-2 max-w-3xl text-sm text-grafite">
          Cada técnica dá a condição do mês (1 Normal = 100, 2 Pré-alerta = 70, 3 Alerta = 40, 4 Alarme = 10). O tipo do equipamento define o peso de
          cada técnica; o índice da usina é a média ponderada pela criticidade (P 1,2 · A 1 · B 0,9 · C 0,8).
        </p>
      </header>
      {children}
    </div>
  )
}

function Criterios(p: { c: CriteriosSaude; admin: boolean; salvar: (c: CriteriosSaude, base: CriteriosSaude) => Promise<boolean> }) {
  // edição em andamento não é apagada quando o arquivo muda (ex.: criticidade de uma TAG lançada na tabela)
  const [ed, setEd] = useState<{ base: CriteriosSaude; c: CriteriosSaude }>()
  const c = ed?.c ?? p.c
  const setC = (n: CriteriosSaude) => setEd((x) => ({ base: x?.base ?? p.c, c: n }))
  const mudou = !!ed && JSON.stringify({ t: ed.c.tipos, f: ed.c.faixas }) !== JSON.stringify({ t: ed.base.tipos, f: ed.base.faixas })
  const peso = (ti: number, t: Tecnica, v: string) =>
    setC({ ...c, tipos: c.tipos.map((x, i) => (i === ti ? { ...x, pesos: { ...x.pesos, [t]: Math.max(0, Number(v) || 0) } } : x)) })
  return (
    <section className="painel criterios-saude overflow-x-auto p-4" aria-label="Critérios e pesos">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="titulo text-lg">Critérios e pesos por tipo de equipamento</h2>
        {!p.admin && <span className="text-xs text-cinza">(só o administrador altera)</span>}
        {p.admin && (
          <span className="ml-auto flex gap-2">
            <button className={btnMini} onClick={() => setC({ ...CRITERIOS_PADRAO, equipamentos: c.equipamentos })}>
              Voltar ao padrão
            </button>
            <button className="bt bt-pri" disabled={!mudou} onClick={() => void p.salvar(c, ed!.base).then((ok) => ok && setEd(undefined))}>
              Salvar critérios
            </button>
          </span>
        )}
      </div>
      <table className="mt-3 text-sm">
        <thead>
          <tr className="text-left text-xs text-cinza">
            <th className="py-1 pr-4 font-medium">Tipo</th>
            {TECNICAS.map((t) => (
              <th key={t.id} className="px-2 py-1 font-medium">
                {t.nome}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {c.tipos.map((tipo, ti) => {
            const soma = TECNICAS.reduce((s, t) => s + (tipo.pesos[t.id] ?? 0), 0)
            return (
              <tr key={tipo.id} className="border-t border-linha">
                <td className="py-1 pr-4">{tipo.nome}</td>
                {TECNICAS.map((t) => (
                  <td key={t.id} className="px-2 py-1">
                    <input
                      className="campo w-16 py-0.5 text-right tabular-nums"
                      type="number"
                      min={0}
                      disabled={!p.admin}
                      aria-label={`Peso de ${t.nome} para ${tipo.nome}`}
                      value={tipo.pesos[t.id] ?? 0}
                      onChange={(e) => peso(ti, t.id, e.target.value)}
                    />
                    <span className="ml-1 text-[11px] text-cinza">{soma ? `${Math.round(((tipo.pesos[t.id] ?? 0) / soma) * 100)}%` : ''}</span>
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="mt-3 flex flex-wrap items-center gap-4 text-sm">
        <span>Faixas:</span>
        {(['bom', 'atencao'] as const).map((f) => (
          <label key={f} className="flex items-center gap-2">
            {NOME_FAIXA[f]} a partir de
            <input
              className="campo w-16 py-0.5 text-right"
              type="number"
              min={0}
              max={100}
              disabled={!p.admin}
              value={c.faixas[f]}
              aria-label={`${NOME_FAIXA[f]} a partir de`}
              onChange={(e) => setC({ ...c, faixas: { ...c.faixas, [f]: Number(e.target.value) || 0 } })}
            />
          </label>
        ))}
        <span className="text-cinza">abaixo de {c.faixas.atencao}: {NOME_FAIXA.critico}</span>
      </div>
      <p className="mt-2 text-xs text-cinza">
        Os números são proporções (a conta normaliza). Peso 0 = a técnica não entra para esse tipo. Proposta inicial, para validar com a equipe e o
        cliente.
      </p>
    </section>
  )
}
