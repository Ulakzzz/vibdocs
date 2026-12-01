// Espectro e sinal no tempo com as ferramentas de análise do OMNITREND:
//   · zoom (arrastar, Ctrl + roda, botões) · eixo em Hz / CPM / ordens · amplitude linear ou log
//   · cursor harmônico (escolher qualquer pico como 1× e ver o que se repete) · bandas laterais (portadora ± espaçamento)
//   · cursor delta (diferença entre dois pontos) · lista de picos · marcadores da cinemática (rolamentos e conjuntos de frequências)
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MarcadorOT } from '../lib/omnitrend/ler'
import { A, CORES, escala, fmt, L, M, type CurvaEsp } from './Graficos'

type Modo = 'simples' | 'harmonico' | 'bandas' | 'delta'
type UnidadeX = 'hz' | 'cpm' | 'ordem'
const COR_HARM = '#FFC20E'
const COR_BANDA = '#38bdf8'
const COR_DELTA = '#fb7185'
const CORES_MARC = ['#34d399', '#a78bfa', '#f97316', '#e879f9', '#22d3ee', '#facc15', '#f87171', '#94a3b8']

interface Pico {
  f: number
  v: number
}

/** Picos (máximos locais) do trecho, maiores primeiro, afastados ao menos `sep` linhas uns dos outros. */
export function acharPicos(c: CurvaEsp, de: number, ate: number, n: number): Pico[] {
  const i0 = Math.max(1, Math.floor(de / c.passo))
  const i1 = Math.min(c.valores.length - 1, Math.ceil(ate / c.passo))
  const sep = Math.max(2, Math.round((i1 - i0) / 150))
  const cand: number[] = []
  for (let i = i0; i < i1; i++) {
    const v = Math.abs(c.valores[i])
    if (v > 0 && v >= Math.abs(c.valores[i - 1]) && v > Math.abs(c.valores[i + 1])) cand.push(i)
  }
  cand.sort((a, b) => Math.abs(c.valores[b]) - Math.abs(c.valores[a]))
  const escolhidos: number[] = []
  for (const i of cand) {
    if (escolhidos.every((j) => Math.abs(j - i) >= sep)) escolhidos.push(i)
    if (escolhidos.length >= n) break
  }
  return escolhidos.map((i) => ({ f: i * c.passo, v: c.valores[i] }))
}

/** Pico mais próximo de f (procura em volta, no raio dado). */
function picoPerto(c: CurvaEsp, f: number, raio: number): Pico {
  const i = Math.round(f / c.passo)
  const r = Math.max(2, Math.round(raio / c.passo))
  let melhor = Math.min(Math.max(0, i), c.valores.length - 1)
  for (let k = Math.max(0, i - r); k <= Math.min(c.valores.length - 1, i + r); k++) if (Math.abs(c.valores[k]) > Math.abs(c.valores[melhor])) melhor = k
  return { f: melhor * c.passo, v: c.valores[melhor] }
}

export function EspectroGrafico({
  curvas,
  rpm,
  unidade,
  sinal = false,
  marcadores = [],
}: {
  curvas: CurvaEsp[]
  rpm?: number
  unidade: string
  sinal?: boolean
  marcadores?: MarcadorOT[]
}) {
  const svg = useRef<SVGSVGElement>(null)
  const [mira, setMira] = useState<number>()
  const fmax = Math.max(...curvas.map((c) => c.passo * c.valores.length))
  const passoMin = Math.min(...curvas.map((c) => c.passo))
  const f1 = rpm ? rpm / 60 : undefined

  // ---------- zoom (eixo X interno sempre em Hz, ou ms no sinal) ----------
  const [jan, setJan] = useState<{ a: number; b: number }>({ a: 0, b: Infinity })
  const [arrasto, setArrasto] = useState<{ de: number; ate: number; px: number }>()
  const limitar = (a: number, b: number) => {
    const larg = Math.min(fmax, Math.max(b - a, passoMin * 20))
    const ini = Math.min(Math.max(0, a), fmax - larg)
    return { a: ini, b: ini + larg }
  }
  const xmin = Math.min(jan.a, fmax * 0.95)
  const xmax = Math.min(jan.b, fmax)
  const ampliado = xmin > 0 || xmax < fmax

  // ---------- análise ----------
  const [modo, setModo] = useState<Modo>('simples')
  const [ux, setUx] = useState<UnidadeX>('hz')
  const [log, setLog] = useState(false)
  const [verPicos, setVerPicos] = useState(true)
  // harmônico: 1× (Hz) ou, no sinal, período (ms) a partir de um instante inicial
  const [fund, setFund] = useState<number | undefined>(sinal ? (f1 ? 1000 / f1 : undefined) : f1)
  const [inicio, setInicio] = useState(0)
  const [nHarm, setNHarm] = useState(10)
  // bandas laterais: portadora e espaçamento (Hz)
  const [portadora, setPortadora] = useState<number>()
  const [espac, setEspac] = useState<number | undefined>(f1)
  const [nBandas, setNBandas] = useState(5)
  // delta: dois pontos
  const [delta, setDelta] = useState<{ a?: Pico; b?: Pico }>({})
  const [fixo, setFixo] = useState<Pico>()
  // marcadores da cinemática ligados (por nome)
  const [ligados, setLigados] = useState<string[]>([])
  const uxEfetiva: UnidadeX = sinal ? 'hz' : ux === 'ordem' && !f1 ? 'hz' : ux

  const conv = (f: number) => (uxEfetiva === 'cpm' ? f * 60 : uxEfetiva === 'ordem' ? f / f1! : f)
  const unX = sinal ? 'ms' : uxEfetiva === 'cpm' ? 'CPM' : uxEfetiva === 'ordem' ? '×' : 'Hz'
  const fx = (f: number) => `${fmt(conv(f))} ${unX}`
  /** texto completo de uma frequência: Hz, CPM e ordem */
  const descreve = (f: number) => (sinal ? `${fmt(f)} ms` : `${fmt(f)} Hz · ${fmt(f * 60)} CPM${f1 ? ` · ${fmt(f / f1)}×` : ''}`)

  // ---------- escala Y ----------
  const vmaxJan = Math.max(1e-9, ...curvas.flatMap((c) => c.valores.slice(Math.floor(xmin / c.passo), Math.ceil(xmax / c.passo) + 1).map(Math.abs)))
  const usaLog = log && !sinal
  const { max, passo } = escala(vmaxJan)
  const vmin = sinal ? -max : 0
  const logMax = Math.ceil(Math.log10(vmaxJan * 1.05))
  const logMin = logMax - 4
  const y = (v: number) =>
    usaLog
      ? A - M.b - ((Math.log10(Math.max(Math.abs(v), 10 ** logMin)) - logMin) / (logMax - logMin)) * (A - M.t - M.b)
      : A - M.b - ((v - vmin) / (max - vmin)) * (A - M.t - M.b)
  const x = (f: number) => M.e + ((f - xmin) / (xmax - xmin)) * (L - M.e - M.d)
  const marcasY = usaLog
    ? Array.from({ length: logMax - logMin + 1 }, (_, i) => 10 ** (logMin + i))
    : Array.from({ length: Math.round((max - vmin) / passo) + 1 }, (_, i) => vmin + i * passo)

  // marcas do eixo X na unidade escolhida
  const dmin = conv(xmin)
  const dmax = conv(xmax)
  const passoD = escala(dmax - dmin).passo
  const marcasX: number[] = []
  for (let d = Math.ceil(dmin / passoD) * passoD; d <= dmax + 1e-9; d += passoD) marcasX.push(d)
  const deConv = (d: number) => (uxEfetiva === 'cpm' ? d / 60 : uxEfetiva === 'ordem' ? d * f1! : d)

  // curvas reduzidas a ~1400 pontos guardando os picos
  const linhas = useMemo(
    () =>
      curvas.map((c) => {
        const i0 = Math.max(0, Math.floor(xmin / c.passo))
        const i1 = Math.min(c.valores.length, Math.ceil(xmax / c.passo) + 1)
        const grupo = Math.max(1, Math.floor((i1 - i0) / 1400))
        const pts: string[] = []
        for (let i = i0; i < i1; i += grupo) {
          let pico = c.valores[i]
          for (let k = 1; k < grupo && i + k < i1; k++) if (Math.abs(c.valores[i + k]) > Math.abs(pico)) pico = c.valores[i + k]
          pts.push(`${x(i * c.passo).toFixed(1)},${y(pico).toFixed(1)}`)
        }
        return pts.join(' ')
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [curvas, xmin, xmax, max, usaLog, logMax],
  )
  const picos = useMemo(() => (curvas[0] ? acharPicos(curvas[0], xmin, xmax, 10) : []), [curvas, xmin, xmax])

  // ---------- mouse ----------
  const naPosicao = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect()
    const fr = Math.min(1, Math.max(0, (((clientX - r.left) / r.width) * L - M.e) / (L - M.e - M.d)))
    return xmin + fr * (xmax - xmin)
  }
  const raioPico = (xmax - xmin) / 120
  const pegarPico = (f: number) => (curvas[0] ? picoPerto(curvas[0], f, raioPico) : { f, v: 0 })
  const clicar = (f: number, shift: boolean) => {
    const p = pegarPico(f)
    if (modo === 'harmonico') {
      if (sinal) {
        // sinal: 1º clique = instante inicial; Shift+clique = período até o ponto clicado
        if (shift) setFund(Math.abs(p.f - inicio) || fund)
        else setInicio(p.f)
      } else setFund(p.f)
    } else if (modo === 'bandas') {
      if (shift && portadora !== undefined) setEspac(Math.abs(p.f - portadora) || espac)
      else setPortadora(p.f)
    } else if (modo === 'delta') setDelta((d) => (!d.a || d.b ? { a: p } : { ...d, b: p }))
    else setFixo(p)
  }
  const mover = (e: React.PointerEvent) => {
    const f = naPosicao(e.clientX)
    setMira(f)
    if (arrasto) setArrasto({ ...arrasto, ate: f })
  }
  const soltar = (e: React.PointerEvent) => {
    if (!arrasto) return
    const r = svg.current!.getBoundingClientRect()
    const moveuPx = Math.abs(e.clientX - arrasto.px)
    if (moveuPx < 5) clicar(arrasto.de, e.shiftKey)
    else if (moveuPx > (r.width * 1) / 100) setJan(limitar(Math.min(arrasto.de, arrasto.ate), Math.max(arrasto.de, arrasto.ate)))
    setArrasto(undefined)
  }
  const ampliar = (fator: number, centro = (xmin + xmax) / 2) => {
    const larg = (xmax - xmin) * fator
    const fr = (centro - xmin) / (xmax - xmin)
    setJan(limitar(centro - larg * fr, centro - larg * fr + larg))
  }
  const deslocar = (fr: number) => setJan(limitar(xmin + (xmax - xmin) * fr, xmax + (xmax - xmin) * fr))
  const atual = useRef({ ampliar, naPosicao })
  useEffect(() => {
    atual.current = { ampliar, naPosicao }
  })
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const roda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.altKey) return
      e.preventDefault()
      atual.current.ampliar(e.deltaY < 0 ? 0.7 : 1 / 0.7, atual.current.naPosicao(e.clientX))
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [])

  // valor da curva perto do cursor (para a legenda)
  const valorEm = (c: CurvaEsp, f: number) => picoPerto(c, f, Math.max(c.passo, (xmax - xmin) / 400))

  // ---------- linhas de análise ----------
  type Linha = { f: number; rot: string; cor: string; forte?: boolean; tracejado?: string }
  const analise: Linha[] = []
  if (modo === 'harmonico' && fund) {
    if (sinal) for (let k = 0; k <= nHarm; k++) analise.push({ f: inicio + k * fund, rot: k ? `${k}T` : 'T0', cor: COR_HARM, forte: k === 0 })
    else for (let k = 1; k <= nHarm; k++) analise.push({ f: k * fund, rot: `${k}×`, cor: COR_HARM, forte: k === 1 })
  }
  if (modo === 'bandas' && portadora !== undefined && espac) {
    analise.push({ f: portadora, rot: 'P', cor: COR_BANDA, forte: true })
    for (let k = 1; k <= nBandas; k++) {
      analise.push({ f: portadora - k * espac, rot: `-${k}`, cor: COR_BANDA, tracejado: '3 3' })
      analise.push({ f: portadora + k * espac, rot: `+${k}`, cor: COR_BANDA, tracejado: '3 3' })
    }
  }
  if (modo === 'delta') {
    if (delta.a) analise.push({ f: delta.a.f, rot: 'A', cor: COR_DELTA, forte: true })
    if (delta.b) analise.push({ f: delta.b.f, rot: 'B', cor: COR_DELTA, forte: true })
  }
  if (modo === 'simples' && fixo) analise.push({ f: fixo.f, rot: '▼', cor: COR_DELTA, forte: true })
  if (modo === 'simples' && !sinal && f1) for (let h = 1; h <= 30; h++) if (h <= 6 || xmax - xmin < f1 * 32) analise.push({ f: h * f1, rot: `${h}×`, cor: 'rot', tracejado: '2 3' })

  // marcadores da cinemática (1×, 2×, 3× de cada frequência)
  const gruposMarc = useMemo(() => {
    const g = new Map<string, MarcadorOT[]>()
    for (const m of marcadores) if (m.hz !== undefined || f1) g.set(m.grupo, [...(g.get(m.grupo) ?? []), m])
    return [...g.entries()]
  }, [marcadores, f1])
  const corDe = (nome: string) => CORES_MARC[marcadores.findIndex((m) => m.nome === nome) % CORES_MARC.length]
  const marc: Linha[] = []
  if (!sinal)
    for (const m of marcadores.filter((m) => ligados.includes(m.nome))) {
      const base = m.hz ?? (f1 ? m.ordem! * f1 : undefined)
      if (!base) continue
      for (let k = 1; k <= 3; k++) marc.push({ f: base * k, rot: `${m.nome.replace(/^\S+\s(?=BP|BS|FT)/, '')}${k > 1 ? ` ${k}×` : ''}`, cor: corDe(m.nome), tracejado: k > 1 ? '4 4' : undefined })
    }
  const visiveis = [...analise, ...marc].filter((l) => l.f >= xmin && l.f <= xmax)

  // ---------- resultados mostrados abaixo do gráfico ----------
  // amplitude na frequência exata (maior valor a até 2 linhas dela); a frequência mostrada é a calculada
  const amp = (f: number) => ({ f, v: curvas[0] ? picoPerto(curvas[0], f, curvas[0].passo * 2).v : 0 })
  const harmTabela =
    modo === 'harmonico' && fund && !sinal
      ? Array.from({ length: nHarm }, (_, i) => ({ k: i + 1, ...amp((i + 1) * fund) })).filter((h) => h.f < fmax)
      : []
  const bandasTabela =
    modo === 'bandas' && portadora !== undefined && espac
      ? Array.from({ length: nBandas * 2 + 1 }, (_, i) => i - nBandas).map((k) => ({ k, ...amp(portadora + k * espac) })).filter((b) => b.f >= 0 && b.f < fmax)
      : []

  const botao = (ativo: boolean) => `zoom-bt ${ativo ? 'on' : ''}`
  const numero = (valor: number | undefined, mudar: (v: number) => void, rotulo: string, passoN = 0.01) => (
    <input
      type="number"
      className="campo w-24 py-0.5 text-xs"
      aria-label={rotulo}
      step={passoN}
      value={valor === undefined ? '' : Number(valor.toFixed(passoN >= 1 ? 0 : 2))}
      onChange={(e) => {
        const v = Number(e.target.value.replace(',', '.'))
        if (Number.isFinite(v) && v > 0) mudar(v)
      }}
    />
  )

  return (
    <div className="grafico-banco">
      {/* ferramentas de análise */}
      <div className="analise-barra">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Cursor">
          <span className="analise-rot">Cursor</span>
          {(
            [
              ['simples', 'Simples'],
              ['harmonico', sinal ? 'Periódico' : 'Harmônicos'],
              ...(sinal ? [] : [['bandas', 'Bandas laterais']]),
              ['delta', 'Delta'],
            ] as [Modo, string][]
          ).map(([m, r]) => (
            <button key={m} className={botao(modo === m)} onClick={() => setModo(m)}>
              {r}
            </button>
          ))}
        </div>
        {!sinal && (
          <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Eixo X">
            <span className="analise-rot">Eixo</span>
            {(
              [
                ['hz', 'Hz'],
                ['cpm', 'CPM'],
                ...(f1 ? [['ordem', 'Ordens']] : []),
              ] as [UnidadeX, string][]
            ).map(([u, r]) => (
              <button key={u} className={botao(uxEfetiva === u)} onClick={() => setUx(u)}>
                {r}
              </button>
            ))}
            <button className={botao(log)} onClick={() => setLog((l) => !l)} title="Amplitude em escala logarítmica">
              Log
            </button>
            <button className={botao(verPicos)} onClick={() => setVerPicos((p) => !p)} title="Marcar os 10 maiores picos do trecho">
              Picos
            </button>
          </div>
        )}
      </div>

      {/* opções do cursor escolhido */}
      <div className="analise-opcoes">
        {modo === 'simples' && (
          <span className="text-cinza">
            Clique num ponto para fixar o cursor. Arraste para ampliar.{f1 && !sinal ? ' As linhas tracejadas amarelas são os múltiplos da rotação.' : ''}
            {fixo && <b className="ml-2 text-texto">▼ {descreve(fixo.f)} · {fmt(fixo.v)} {unidade}</b>}
          </span>
        )}
        {modo === 'harmonico' && !sinal && (
          <>
            <span>1× =</span>
            {numero(fund, setFund, 'Frequência do 1× (Hz)')}
            <span>Hz{fund ? ` (${fmt(fund * 60)} CPM${f1 ? ` · ${fmt(fund / f1)}× da rotação` : ''})` : ''}</span>
            <span className="ml-2">quantos:</span>
            {numero(nHarm, (v) => setNHarm(Math.min(40, Math.round(v))), 'Quantidade de harmônicos', 1)}
            {f1 && (
              <button className="zoom-bt" onClick={() => setFund(f1)}>
                usar a rotação ({fmt(f1)} Hz)
              </button>
            )}
            <span className="text-cinza">Clique num pico para usá-lo como 1× e ver os múltiplos dele.</span>
          </>
        )}
        {modo === 'harmonico' && sinal && (
          <>
            <span>Período T =</span>
            {numero(fund, setFund, 'Período (ms)')}
            <span>ms{fund ? ` (${fmt(1000 / fund)} Hz${f1 ? ` · ${fmt(1000 / fund / f1)}× da rotação` : ''})` : ''}</span>
            <span className="ml-2">a partir de</span>
            {numero(inicio || undefined, setInicio, 'Instante inicial (ms)')}
            <span>ms</span>
            {f1 && (
              <button className="zoom-bt" onClick={() => setFund(1000 / f1)}>
                1 volta ({fmt(1000 / f1)} ms)
              </button>
            )}
            <span className="text-cinza">Clique num impacto para começar dele; Shift + clique no próximo para medir o período.</span>
          </>
        )}
        {modo === 'bandas' && (
          <>
            <span>Portadora</span>
            {numero(portadora, setPortadora, 'Frequência da portadora (Hz)')}
            <span>Hz · espaçamento</span>
            {numero(espac, setEspac, 'Espaçamento das bandas (Hz)')}
            <span>Hz{espac && f1 ? ` (${fmt(espac / f1)}×)` : ''}</span>
            <span className="ml-2">pares:</span>
            {numero(nBandas, (v) => setNBandas(Math.min(15, Math.round(v))), 'Pares de bandas', 1)}
            {f1 && (
              <button className="zoom-bt" onClick={() => setEspac(f1)}>
                espaçamento = rotação
              </button>
            )}
            {marcadores
              .filter((m) => /FTF/.test(m.nome) && m.ordem && f1)
              .slice(0, 2)
              .map((m) => (
                <button key={m.nome} className="zoom-bt" onClick={() => setEspac(m.ordem! * f1!)}>
                  = {m.nome}
                </button>
              ))}
            <span className="text-cinza">Clique no pico central; Shift + clique numa banda para medir o espaçamento.</span>
          </>
        )}
        {modo === 'delta' && (
          <span>
            {delta.a ? (
              <>
                <b style={{ color: COR_DELTA }}>A</b> {descreve(delta.a.f)} · {fmt(delta.a.v)} {unidade}
                {delta.b && (
                  <>
                    {' '}· <b style={{ color: COR_DELTA }}>B</b> {descreve(delta.b.f)} · {fmt(delta.b.v)} {unidade}
                    <b className="ml-2">
                      Δ ={' '}
                      {sinal
                        ? `${fmt(Math.abs(delta.b.f - delta.a.f))} ms → ${fmt(1000 / Math.abs(delta.b.f - delta.a.f || 1))} Hz${f1 ? ` (${fmt(1000 / Math.abs(delta.b.f - delta.a.f || 1) / f1)}×)` : ''}`
                        : descreve(Math.abs(delta.b.f - delta.a.f))}
                    </b>
                  </>
                )}
              </>
            ) : (
              <span className="text-cinza">Clique em dois pontos (A e B) para medir a distância entre eles.</span>
            )}
          </span>
        )}
      </div>

      {/* zoom */}
      <div className="mb-1 flex flex-wrap items-center justify-end gap-1 text-xs">
        <span className="mr-auto text-cinza" data-janela>
          {ampliado
            ? `Mostrando ${fx(xmin)} a ${fx(xmax)} · duplo clique volta ao gráfico inteiro`
            : 'Arraste sobre o gráfico para ampliar um trecho (ou Ctrl + roda do mouse)'}
        </span>
        <button className="zoom-bt" onClick={() => deslocar(-0.5)} disabled={xmin <= 0} aria-label="Mover para a esquerda">
          ◀
        </button>
        <button className="zoom-bt" onClick={() => ampliar(0.5)} aria-label="Ampliar">
          +
        </button>
        <button className="zoom-bt" onClick={() => ampliar(2)} disabled={!ampliado} aria-label="Reduzir">
          −
        </button>
        <button className="zoom-bt" onClick={() => deslocar(0.5)} disabled={xmax >= fmax} aria-label="Mover para a direita">
          ▶
        </button>
        {!sinal && f1 && (
          <button className="zoom-bt" onClick={() => setJan(limitar(0, f1 * 10.5))} title="De 0 a 10 vezes a rotação">
            0–10×
          </button>
        )}
        <button className={botao(!ampliado)} onClick={() => setJan({ a: 0, b: Infinity })}>
          tudo
        </button>
      </div>

      <svg
        ref={svg}
        viewBox={`0 0 ${L} ${A}`}
        onPointerMove={mover}
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.currentTarget.setPointerCapture(e.pointerId)
          const f = naPosicao(e.clientX)
          setArrasto({ de: f, ate: f, px: e.clientX })
        }}
        onPointerUp={soltar}
        onPointerCancel={() => setArrasto(undefined)}
        onPointerLeave={() => setMira(undefined)}
        onDoubleClick={() => setJan({ a: 0, b: Infinity })}
        style={{ cursor: 'crosshair', touchAction: 'pan-y', userSelect: 'none' }}
        role="img"
        aria-label={sinal ? 'Sinal no tempo' : 'Espectro'}
      >
        <defs>
          <clipPath id="recorte-esp">
            <rect x={M.e} y={0} width={L - M.e - M.d} height={A - M.b} />
          </clipPath>
        </defs>
        {marcasY.map((v) => (
          <g key={v}>
            <line x1={M.e} x2={L - M.d} y1={y(v)} y2={y(v)} className="grade" />
            <text x={M.e - 6} y={y(v) + 4} textAnchor="end" className="eixo">
              {usaLog ? (v >= 1 ? fmt(v) : v.toLocaleString('pt-BR', { maximumSignificantDigits: 1 })) : fmt(v)}
            </text>
          </g>
        ))}
        {marcasX.map((d) => (
          <text key={d} x={x(deConv(d))} y={A - M.b + 16} textAnchor="middle" className="eixo">
            {fmt(d)}
          </text>
        ))}
        <g clipPath="url(#recorte-esp)">
          {visiveis.map((l, i) => (
            <g key={i}>
              <line
                x1={x(l.f)}
                x2={x(l.f)}
                y1={M.t}
                y2={A - M.b}
                className={l.cor === 'rot' ? 'harmonico' : 'analise-linha'}
                style={l.cor === 'rot' ? undefined : { stroke: l.cor, strokeWidth: l.forte ? 1.6 : 1, strokeDasharray: l.tracejado }}
              />
              <text
                x={x(l.f) + 3}
                y={M.t + 10 + (marc.includes(l) ? 12 * ((marc.indexOf(l) % 3) + 1) : 0)}
                className={l.cor === 'rot' ? 'eixo harm-txt' : 'eixo cor-propria'}
                style={l.cor === 'rot' ? undefined : { fill: l.cor, fontWeight: 700 }}
              >
                {l.rot}
              </text>
            </g>
          ))}
          {linhas.map((pts, k) => (
            <polyline key={k} points={pts} className="serie fina" style={{ color: CORES[k % CORES.length], opacity: k ? 0.75 : 1 }} />
          ))}
          {verPicos &&
            !sinal &&
            picos.map((p, i) => (
              <g key={i}>
                <circle cx={x(p.f)} cy={y(p.v)} r="3" className="pico-marca" />
                {i < 5 && (
                  <text x={x(p.f)} y={y(p.v) - 6} textAnchor="middle" className="eixo pico-txt">
                    {fmt(conv(p.f))}
                  </text>
                )}
              </g>
            ))}
          {arrasto && Math.abs(x(arrasto.ate) - x(arrasto.de)) > 3 && (
            <rect x={x(Math.min(arrasto.de, arrasto.ate))} width={Math.abs(x(arrasto.ate) - x(arrasto.de))} y={M.t} height={A - M.b - M.t} className="zoom-selecao" />
          )}
          {mira !== undefined && <line x1={x(mira)} x2={x(mira)} y1={M.t} y2={A - M.b} className="mira" />}
        </g>
        <text x={L - M.d} y={A - 4} textAnchor="end" className="eixo">
          {unX}
        </text>
        <text x={12} y={M.t + 4} className="eixo" transform={`rotate(-90 12 ${M.t + 4})`} textAnchor="end">
          {unidade}
          {usaLog ? ' (log)' : ''}
        </text>
      </svg>

      <div className="legenda-banco">
        {curvas.map((c, k) => {
          const p = mira !== undefined ? valorEm(c, mira) : undefined
          return (
            <span key={k}>
              <i style={{ background: CORES[k % CORES.length] }} />
              {c.nome}
              {p && (
                <b>
                  {fx(p.f)}
                  {!sinal && f1 && uxEfetiva !== 'ordem' ? ` (${fmt(p.f / f1)}×)` : ''} · {fmt(p.v)} {unidade}
                </b>
              )}
            </span>
          )
        })}
        {f1 && (
          <span className="text-cinza">
            rotação {Math.round(f1 * 60)} rpm = {fmt(f1)} Hz
          </span>
        )}
      </div>

      {/* marcadores da cinemática do ponto (rolamentos, conjuntos de frequências do OMNITREND) */}
      {!sinal && gruposMarc.length > 0 && (
        <div className="analise-marcadores">
          <span className="analise-rot">Frequências de falha</span>
          {gruposMarc.map(([grupo, ms]) => (
            <span key={grupo} className="analise-grupo">
              {!(ms.length === 1 && ms[0].nome === grupo) && <small>{grupo}</small>}
              {ms.map((m) => {
                const on = ligados.includes(m.nome)
                const f = m.hz ?? m.ordem! * f1!
                return (
                  <button
                    key={m.nome}
                    className={`zoom-bt ${on ? 'marc-on' : ''}`}
                    style={on ? { background: corDe(m.nome), borderColor: corDe(m.nome), color: '#000' } : undefined}
                    title={`${m.nome}: ${m.hz !== undefined ? `${fmt(m.hz)} Hz fixo` : `${fmt(m.ordem!)}× da rotação`} = ${descreve(f)} (mostra 1×, 2× e 3×)`}
                    onClick={() => setLigados((l) => (on ? l.filter((x) => x !== m.nome) : [...l, m.nome]))}
                  >
                    {m.nome.replace(/^\S+\s(?=BP|BS|FT)/, '')} <small>{m.hz !== undefined ? `${fmt(m.hz)} Hz` : `${fmt(m.ordem!)}×`}</small>
                  </button>
                )
              })}
            </span>
          ))}
          {ligados.length > 0 && (
            <button className="zoom-bt" onClick={() => setLigados([])}>
              limpar
            </button>
          )}
        </div>
      )}

      {/* tabelas de resultado */}
      {(harmTabela.length > 0 || bandasTabela.length > 0 || (verPicos && !sinal && picos.length > 0)) && (
        <div className="analise-tabelas">
          {harmTabela.length > 0 && (
            <table className="banco-tabela">
              <caption>Harmônicos do 1× = {descreve(fund!)}</caption>
              <thead>
                <tr>
                  <th>Ordem</th>
                  <th>Frequência</th>
                  <th>Amplitude</th>
                </tr>
              </thead>
              <tbody>
                {harmTabela.map((h) => (
                  <tr key={h.k}>
                    <td>{h.k}×</td>
                    <td>{fx(h.f)}</td>
                    <td>
                      {fmt(h.v)} {unidade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {bandasTabela.length > 0 && (
            <table className="banco-tabela">
              <caption>
                Bandas laterais: portadora {descreve(portadora!)} ± {fmt(espac!)} Hz
              </caption>
              <thead>
                <tr>
                  <th>Banda</th>
                  <th>Frequência</th>
                  <th>Amplitude</th>
                </tr>
              </thead>
              <tbody>
                {bandasTabela.map((b) => (
                  <tr key={b.k} className={b.k === 0 ? 'font-bold' : ''}>
                    <td>{b.k === 0 ? 'Portadora' : b.k > 0 ? `+${b.k}` : b.k}</td>
                    <td>{fx(b.f)}</td>
                    <td>
                      {fmt(b.v)} {unidade}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {verPicos && !sinal && picos.length > 0 && (
            <table className="banco-tabela" data-picos>
              <caption>Maiores picos do trecho</caption>
              <thead>
                <tr>
                  <th>Frequência</th>
                  {f1 && <th>Ordem</th>}
                  <th>Amplitude</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {picos.map((p, i) => (
                  <tr key={i}>
                    <td>
                      {fmt(p.f)} Hz <small className="text-cinza">{fmt(p.f * 60)} CPM</small>
                    </td>
                    {f1 && <td>{fmt(p.f / f1)}×</td>}
                    <td>
                      {fmt(p.v)} {unidade}
                    </td>
                    <td className="whitespace-nowrap">
                      <button className="zoom-bt" title="Usar este pico como 1× e ver os harmônicos dele" onClick={() => (setFund(p.f), setModo('harmonico'))}>
                        1×
                      </button>{' '}
                      <button className="zoom-bt" title="Usar este pico como portadora das bandas laterais" onClick={() => (setPortadora(p.f), setModo('bandas'))}>
                        portadora
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  )
}
