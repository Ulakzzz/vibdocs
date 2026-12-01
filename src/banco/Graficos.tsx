// Gráficos do banco de vibração (SVG próprio, leve): tendência dos globais e espectro com harmônicos da rotação.
import { useEffect, useMemo, useRef, useState } from 'react'
import type { Limites } from '../lib/omnitrend/ler'

export const CORES = ['#FFC20E', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#f97316', '#e879f9', '#94a3b8']
const L = 900
const A = 300
const M = { e: 52, d: 16, t: 14, b: 34 }

function escala(max: number) {
  if (max <= 0) return { max: 1, passo: 0.2 }
  const bruto = max / 5
  const p = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto)!
  return { max: Math.ceil((max * 1.05) / passo) * passo, passo }
}
const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)).replace('.', ',')
const data = (t: number) => new Date(t * 1000).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })

export interface SerieTend {
  nome: string
  pontos: { t: number; v: number }[]
}

/** Tendência no tempo (uma linha por ponto de medição) com as faixas de alarme/alerta. */
export function Tendencia({ series, limites, unidade }: { series: SerieTend[]; limites?: Limites; unidade: string }) {
  const [mira, setMira] = useState<number>()
  const svg = useRef<SVGSVGElement>(null)
  const todos = series.flatMap((s) => s.pontos)
  const t0 = Math.min(...todos.map((p) => p.t))
  const t1 = Math.max(...todos.map((p) => p.t))
  const vmax = Math.max(...todos.map((p) => p.v), limites?.alarme ?? 0, limites?.alerta ?? 0)
  const { max, passo } = escala(vmax)
  const x = (t: number) => M.e + ((t - t0) / Math.max(1, t1 - t0)) * (L - M.e - M.d)
  const y = (v: number) => A - M.b - (v / max) * (A - M.t - M.b)
  if (!todos.length) return <p className="py-10 text-center text-sm text-cinza">Sem medições.</p>
  const anos: number[] = []
  for (let a = new Date(t0 * 1000).getFullYear() + 1; a <= new Date(t1 * 1000).getFullYear(); a++) anos.push(new Date(a, 0, 1).getTime() / 1000)

  const mover = (e: React.PointerEvent) => {
    const r = svg.current!.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * L
    setMira(t0 + ((px - M.e) / (L - M.e - M.d)) * (t1 - t0))
  }
  const perto = mira === undefined ? [] : series.map((s) => s.pontos.reduce((a, p) => (Math.abs(p.t - mira) < Math.abs(a.t - mira) ? p : a), s.pontos[0]))

  return (
    <div className="grafico-banco">
      <svg ref={svg} viewBox={`0 0 ${L} ${A}`} onPointerMove={mover} onPointerLeave={() => setMira(undefined)} role="img" aria-label="Tendência">
        {Array.from({ length: Math.round(max / passo) + 1 }, (_, i) => i * passo).map((v) => (
          <g key={v}>
            <line x1={M.e} x2={L - M.d} y1={y(v)} y2={y(v)} className="grade" />
            <text x={M.e - 6} y={y(v) + 4} textAnchor="end" className="eixo">
              {fmt(v)}
            </text>
          </g>
        ))}
        {anos.map((t) => (
          <g key={t}>
            <line x1={x(t)} x2={x(t)} y1={M.t} y2={A - M.b} className="grade" />
            <text x={x(t)} y={A - M.b + 16} textAnchor="middle" className="eixo">
              {new Date(t * 1000).getFullYear()}
            </text>
          </g>
        ))}
        {limites?.alerta !== undefined && limites.alerta < max && (
          <g>
            <line x1={M.e} x2={L - M.d} y1={y(limites.alerta)} y2={y(limites.alerta)} className="lim-alerta" />
            <text x={L - M.d - 4} y={y(limites.alerta) - 4} textAnchor="end" className="eixo lim-txt">
              alerta {fmt(limites.alerta)}
            </text>
          </g>
        )}
        {limites?.alarme !== undefined && limites.alarme <= max && (
          <g>
            <line x1={M.e} x2={L - M.d} y1={y(limites.alarme)} y2={y(limites.alarme)} className="lim-alarme" />
            <text x={L - M.d - 4} y={y(limites.alarme) - 4} textAnchor="end" className="eixo lim-txt">
              alarme {fmt(limites.alarme)}
            </text>
          </g>
        )}
        {series.map((s, k) => (
          <g key={k} style={{ color: CORES[k % CORES.length] }}>
            <polyline className="serie" points={s.pontos.map((p) => `${x(p.t)},${y(p.v)}`).join(' ')} />
            {s.pontos.map((p, i) => (
              <circle key={i} cx={x(p.t)} cy={y(p.v)} r="2.6" className="marca" />
            ))}
          </g>
        ))}
        {mira !== undefined && perto[0] && (
          <g>
            <line x1={x(perto[0].t)} x2={x(perto[0].t)} y1={M.t} y2={A - M.b} className="mira" />
            {perto.map((p, k) => p && <circle key={k} cx={x(p.t)} cy={y(p.v)} r="5" fill="none" stroke={CORES[k % CORES.length]} strokeWidth="2" />)}
          </g>
        )}
        <text x={12} y={M.t + 4} className="eixo" transform={`rotate(-90 12 ${M.t + 4})`} textAnchor="end">
          {unidade}
        </text>
      </svg>
      <div className="legenda-banco">
        {series.map((s, k) => (
          <span key={k}>
            <i style={{ background: CORES[k % CORES.length] }} />
            {s.nome}
            {perto[k] && mira !== undefined && (
              <b>
                {fmt(perto[k].v)} {unidade} · {data(perto[k].t)}
              </b>
            )}
          </span>
        ))}
      </div>
    </div>
  )
}

export interface CurvaEsp {
  nome: string
  passo: number
  valores: number[]
}

/** Espectro (uma ou mais curvas sobrepostas) com marcas de harmônicos da rotação.
 *  Zoom: arrastar sobre o gráfico amplia o trecho; Ctrl + roda do mouse amplia/reduz em volta do cursor;
 *  botões ◀ + − ▶, "0–10×" (espectro) e "tudo"; duplo clique volta ao gráfico inteiro. */
export function EspectroGrafico({ curvas, rpm, unidade, sinal = false }: { curvas: CurvaEsp[]; rpm?: number; unidade: string; sinal?: boolean }) {
  const [mira, setMira] = useState<number>()
  const svg = useRef<SVGSVGElement>(null)
  const fmax = Math.max(...curvas.map((c) => c.passo * c.valores.length))
  // janela visível no eixo X (Hz ou ms)
  const [jan, setJan] = useState<{ a: number; b: number }>({ a: 0, b: Infinity })
  const [arrasto, setArrasto] = useState<{ de: number; ate: number }>()
  const passoMin = Math.min(...curvas.map((c) => c.passo))
  const limitar = (a: number, b: number) => {
    const larg = Math.min(fmax, Math.max(b - a, passoMin * 20)) // no mínimo ~20 linhas na tela
    const ini = Math.min(Math.max(0, a), fmax - larg)
    return { a: ini, b: ini + larg }
  }
  const xmin = Math.min(jan.a, fmax * 0.95)
  const xmax = Math.min(jan.b, fmax)
  const ampliado = xmin > 0 || xmax < fmax
  const vmax = Math.max(1e-9, ...curvas.flatMap((c) => c.valores.slice(Math.floor(xmin / c.passo), Math.ceil(xmax / c.passo) + 1).map(Math.abs)))
  const { max, passo } = escala(vmax)
  const vmin = sinal ? -max : 0
  const x = (f: number) => M.e + ((f - xmin) / (xmax - xmin)) * (L - M.e - M.d)
  const y = (v: number) => A - M.b - ((v - vmin) / (max - vmin)) * (A - M.t - M.b)
  // reduz a ~1400 pontos guardando o pico de cada faixa (o espectro não perde os picos)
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
    [curvas, xmin, xmax, max],
  )
  const f1 = rpm ? rpm / 60 : undefined
  const passoX = escala(xmax - xmin).passo
  const naPosicao = (clientX: number) => {
    const r = svg.current!.getBoundingClientRect()
    const fr = Math.min(1, Math.max(0, (((clientX - r.left) / r.width) * L - M.e) / (L - M.e - M.d)))
    return xmin + fr * (xmax - xmin)
  }
  const mover = (e: React.PointerEvent) => {
    const f = naPosicao(e.clientX)
    setMira(f)
    if (arrasto) setArrasto({ ...arrasto, ate: f })
  }
  const soltar = () => {
    if (arrasto && Math.abs(arrasto.ate - arrasto.de) > (xmax - xmin) / 100)
      setJan(limitar(Math.min(arrasto.de, arrasto.ate), Math.max(arrasto.de, arrasto.ate)))
    setArrasto(undefined)
  }
  const ampliar = (fator: number, centro = (xmin + xmax) / 2) => {
    const larg = (xmax - xmin) * fator
    const fr = (centro - xmin) / (xmax - xmin)
    setJan(limitar(centro - larg * fr, centro - larg * fr + larg))
  }
  const deslocar = (fr: number) => setJan(limitar(xmin + (xmax - xmin) * fr, xmax + (xmax - xmin) * fr))
  // Ctrl + roda do mouse: ouvinte não passivo para não rolar a página junto
  const atual = useRef({ ampliar, naPosicao })
  useEffect(() => {
    atual.current = { ampliar, naPosicao }
  })
  useEffect(() => {
    const el = svg.current
    if (!el) return
    const roda = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.altKey) return // sem tecla, a roda rola a página normalmente
      e.preventDefault()
      atual.current.ampliar(e.deltaY < 0 ? 0.7 : 1 / 0.7, atual.current.naPosicao(e.clientX))
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [])
  const valorEm = (c: CurvaEsp, f: number) => {
    const i = Math.round(f / c.passo)
    const viz = Math.max(1, Math.round((xmax - xmin) / c.passo / 400))
    let melhor = i
    for (let k = Math.max(0, i - viz); k <= Math.min(c.valores.length - 1, i + viz); k++)
      if (Math.abs(c.valores[k]) > Math.abs(c.valores[melhor] ?? 0)) melhor = k
    return { f: melhor * c.passo, v: c.valores[melhor] ?? 0 }
  }
  const un = sinal ? 'ms' : 'Hz'
  const marcasX: number[] = []
  for (let f = Math.ceil(xmin / passoX) * passoX; f <= xmax + 1e-9; f += passoX) marcasX.push(f)
  return (
    <div className="grafico-banco">
      <div className="mb-1 flex flex-wrap items-center justify-end gap-1 text-xs">
        <span className="mr-auto text-cinza" data-janela>
          {ampliado
            ? `Mostrando ${fmt(xmin)} a ${fmt(xmax)} ${un} · duplo clique volta ao gráfico inteiro`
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
        <button className={`zoom-bt ${ampliado ? '' : 'on'}`} onClick={() => setJan({ a: 0, b: Infinity })}>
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
          setArrasto({ de: f, ate: f })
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
        {Array.from({ length: Math.round((max - vmin) / passo) + 1 }, (_, i) => vmin + i * passo).map((v) => (
          <g key={v}>
            <line x1={M.e} x2={L - M.d} y1={y(v)} y2={y(v)} className="grade" />
            <text x={M.e - 6} y={y(v) + 4} textAnchor="end" className="eixo">
              {fmt(v)}
            </text>
          </g>
        ))}
        {marcasX.map((f) => (
          <text key={f} x={x(f)} y={A - M.b + 16} textAnchor="middle" className="eixo">
            {fmt(f)}
          </text>
        ))}
        <g clipPath="url(#recorte-esp)">
          {!sinal &&
            f1 &&
            Array.from({ length: 30 }, (_, i) => i + 1)
              .filter((h) => h * f1 >= xmin && h * f1 <= xmax && (h <= 6 || xmax - xmin < f1 * 32))
              .map((h) => (
                <g key={h}>
                  <line x1={x(h * f1)} x2={x(h * f1)} y1={M.t} y2={A - M.b} className="harmonico" />
                  <text x={x(h * f1) + 3} y={M.t + 10} className="eixo harm-txt">
                    {h}×
                  </text>
                </g>
              ))}
          {linhas.map((pts, k) => (
            <polyline key={k} points={pts} className="serie fina" style={{ color: CORES[k % CORES.length], opacity: k ? 0.75 : 1 }} />
          ))}
          {arrasto && (
            <rect
              x={x(Math.min(arrasto.de, arrasto.ate))}
              width={Math.abs(x(arrasto.ate) - x(arrasto.de))}
              y={M.t}
              height={A - M.b - M.t}
              className="zoom-selecao"
            />
          )}
          {mira !== undefined && <line x1={x(mira)} x2={x(mira)} y1={M.t} y2={A - M.b} className="mira" />}
        </g>
        <text x={L - M.d} y={A - 4} textAnchor="end" className="eixo">
          {un}
        </text>
        <text x={12} y={M.t + 4} className="eixo" transform={`rotate(-90 12 ${M.t + 4})`} textAnchor="end">
          {unidade}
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
                  {fmt(p.f)} {un}
                  {!sinal && f1 ? ` (${fmt(p.f / f1)}×)` : ''} · {fmt(p.v)} {unidade}
                </b>
              )}
            </span>
          )
        })}
        {f1 && !sinal && (
          <span className="text-cinza">
            rotação {Math.round(f1 * 60)} rpm = {fmt(f1)} Hz
          </span>
        )}
      </div>
    </div>
  )
}
