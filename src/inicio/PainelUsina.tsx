// Página da usina (opção B): números do mês, tabela de áreas (status, anomalias, alarmes, quem está nela)
// e dois gráficos (anomalias nos últimos 6 meses e condição dos equipamentos do mês). Clicar na área abre o relatório.
import { useEffect, useMemo, useState } from 'react'
import { CONDICOES } from '../lib/condicao'
import { siglaArea, type LinhaControle } from '../lib/controle'
import { mesCurto } from '../lib/historico'
import { anomaliasDe, condicoesDoMes, resumoAreas, totais, ultimosMeses, type RelsDoMes, type StatusArea } from '../lib/painelUsina'
import { relatoriosDoMes, siglasComRascunho } from '../lib/rascunho'
import { gravarBlob, subpasta } from '../lib/pasta'
import { STATUS_RELATORIO } from '../lib/relatorio'
import type { Sinal } from '../lib/sinais'
import { Carregando } from '../ui/Contador'
import { Rostos } from '../ui/Rostos'

const NOME_STATUS: Record<StatusArea, { nome: string; cor: string }> = {
  falta: { nome: 'Falta', cor: '#f87171' },
  erro: { nome: 'Não foi possível ler', cor: '#9ca3af' },
  ...STATUS_RELATORIO,
}

export function PainelUsina(p: {
  usina: string
  mesRef: string
  linhas: LinhaControle[]
  raiz?: FileSystemDirectoryHandle
  presenca: Sinal[]
  abrirArea: (sigla: string) => void
  /** pode gravar na pasta (gera o PDF do painel) */
  podeGravar?: boolean
}) {
  const { usina, mesRef, linhas, raiz } = p
  const siglas = useMemo(() => [...new Set(linhas.map((l) => siglaArea(l.local)))], [linhas])
  const [dados, setDados] = useState<{ chave: string; rels: RelsDoMes; porMes: number[] }>()
  const chave = `${usina}|${mesRef}|${siglas.join(',')}`

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const rels = await relatoriosDoMes(raiz, usina, mesRef, siglas)
      const meses = ultimosMeses(mesRef)
      const porMes = await Promise.all(
        meses.map(async (m) => {
          if (m === mesRef) return anomaliasDe(rels)
          if (!raiz) return 0
          return anomaliasDe(await relatoriosDoMes(raiz, usina, m, await siglasComRascunho(raiz, usina, m)))
        }),
      )
      if (vivo) setDados({ chave, rels, porMes }) // trocou de usina/mês no meio: resultado antigo é ignorado
    })().catch(() => vivo && setDados({ chave, rels: {}, porMes: [] }))
    return () => {
      vivo = false
    }
  }, [chave, raiz, usina, mesRef, siglas])

  if (!linhas.length)
    return (
      <section className="painel-usina p-5">
        <div className="painel p-6 text-sm text-cinza">Nenhuma área na planilha de controle deste mês. Escolha outro mês no topo.</div>
      </section>
    )
  if (!dados || dados.chave !== chave) return <Carregando texto={`Lendo as áreas de ${usina}…`} />

  const areas = resumoAreas(linhas, dados.rels)
  const t = totais(areas)
  const cond = condicoesDoMes(linhas, dados.rels)
  const meses = ultimosMeses(mesRef)
  const maxMes = Math.max(1, ...dados.porMes)
  const totalCond = Math.max(1, cond.normal + cond.pre + cond.alerta + cond.alarme + cond.outras)
  const fatias: [string, number, string][] = [
    ['Normal', cond.normal, CONDICOES['1'].cor],
    ['Pré-alerta', cond.pre, CONDICOES['2'].cor],
    ['Alerta', cond.alerta, CONDICOES['3'].cor],
    ['Alarme', cond.alarme, CONDICOES['4'].cor],
    ['Outras', cond.outras, '#9ca3af'],
  ]

  return (
    <section className="painel-usina space-y-4 overflow-auto p-5" aria-label={`Visão da usina ${usina}`}>
      {p.podeGravar && (
        <div className="flex justify-end">
          <BotaoPdfPainel usina={usina} mesRef={mesRef} linhas={linhas} rels={dados.rels} raiz={raiz} />
        </div>
      )}
      <div className="painel-totais grid grid-cols-1 gap-3 sm:grid-cols-3">
        {(
          [
            ['Relatórios faltando', `${t.faltando} de ${t.total}`, `áreas de ${mesCurto(mesRef)} sem rascunho`],
            ['Anomalias no mês', String(t.anomalias), 'somando todas as áreas'],
            ['Em alarme', String(t.alarme), 'equipamentos com condição de alarme'],
          ] as const
        ).map(([rotulo, valor, dica]) => (
          <div key={rotulo} className="numero painel px-4 py-3">
            <div className="text-[13px] text-cinza">{rotulo}</div>
            <div className="titulo-grande mt-1 text-[28px]">{valor}</div>
            <div className="mt-1 text-xs text-cinza">{dica}</div>
          </div>
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="painel overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-linha text-left text-xs text-cinza">
                <th className="px-4 py-2.5 font-medium">Área</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Equip.</th>
                <th className="px-3 py-2.5 text-right font-medium">Anomalias</th>
                <th className="px-3 py-2.5 text-right font-medium">Alarme</th>
                <th className="px-4 py-2.5 font-medium">
                  <span className="sr-only">Quem está</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {areas.map((a) => {
                const st = NOME_STATUS[a.status]
                return (
                  <tr key={a.sigla} className="linha-viva cursor-pointer border-b border-linha last:border-0" onClick={() => p.abrirArea(a.sigla)}>
                    <td className="px-4 py-2.5">
                      <button type="button" className="text-left font-semibold hover:underline" onClick={(e) => (e.stopPropagation(), p.abrirArea(a.sigla))}>
                        {a.sigla}
                        {a.titulo !== a.sigla && <span className="ml-2 font-normal text-cinza">{a.titulo}</span>}
                      </button>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full" style={{ background: st.cor }} aria-hidden />
                        {st.nome}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{a.equipamentos}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{a.anomalias}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${a.alarme ? 'font-semibold text-red-600' : ''}`}>{a.alarme}</td>
                    <td className="px-4 py-2.5" onClick={(e) => e.stopPropagation()}>
                      <Rostos pessoas={p.presenca.filter((s) => s.usina === usina && s.area === a.sigla)} />
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="space-y-4">
          <div className="painel grafico-meses p-4">
            <div className="text-sm font-semibold">Anomalias por mês</div>
            <div className="mt-3 flex h-36 items-end gap-2" role="img" aria-label={meses.map((m, i) => `${mesCurto(m)}: ${dados.porMes[i] ?? 0}`).join(', ')}>
              {meses.map((m, i) => {
                const v = dados.porMes[i] ?? 0
                return (
                  <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                    <span className="text-xs tabular-nums">{v}</span>
                    <div
                      data-valor={v}
                      className={`w-full rounded-t-[6px] ${m === mesRef ? 'bg-sinal' : 'bg-[#d3d1c7]'}`}
                      style={{ height: `${Math.max(2, (v / maxMes) * 100)}%` }}
                    />
                    <span className="text-[11px] text-cinza">{mesCurto(m)}</span>
                  </div>
                )
              })}
            </div>
          </div>

          <div className="painel grafico-condicao p-4">
            <div className="text-sm font-semibold">Condição dos equipamentos</div>
            <div className="mt-3 flex h-4 overflow-hidden rounded-full bg-[#eeede8]" aria-hidden>
              {fatias.map(([nome, v, cor]) => (v ? <div key={nome} style={{ width: `${(v / totalCond) * 100}%`, background: cor }} /> : null))}
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
              {fatias.map(([nome, v, cor]) => (
                <li key={nome} className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-sm border border-black/10" style={{ background: cor }} aria-hidden />
                  <span>
                    {nome} <b className="tabular-nums">{v}</b>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Gera o painel do mês em PDF (uma página, para o celular), grava em VibDocs/paineis e baixa. */
function BotaoPdfPainel(p: { usina: string; mesRef: string; linhas: LinhaControle[]; rels: RelsDoMes; raiz?: FileSystemDirectoryHandle }) {
  const [estado, setEstado] = useState('')
  const gerar = async () => {
    setEstado('gerando…')
    try {
      const { caminhoPainel, gerarPainelPdf, montarDadosPainel } = await import('../lib/painelPdf')
      const blob = await gerarPainelPdf(montarDadosPainel(p.usina, p.mesRef, p.linhas, p.rels))
      const c = caminhoPainel(p.usina, p.mesRef)
      if (p.raiz) await gravarBlob(await subpasta(p.raiz, c.slice(0, -1), true), c.at(-1)!, blob)
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Painel ${p.usina} ${p.mesRef}.pdf`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 5000)
      setEstado(p.raiz ? `salvo em ${c.join('/')}` : 'pronto')
    } catch (e) {
      setEstado(`falhou: ${e instanceof Error ? e.message : e}`)
    }
  }
  return (
    <div className="flex items-center gap-2 text-xs text-cinza">
      {estado && <span data-estado-pdf>{estado}</span>}
      <button className="balao-comentarios" onClick={() => void gerar()} title="Uma página com o resumo do mês, para ler no celular">
        PDF do painel
      </button>
    </div>
  )
}
