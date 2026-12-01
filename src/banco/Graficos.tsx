// Gráficos do banco de vibração (SVG próprio, leve): tendência dos globais e espectro com harmônicos da rotação.
import { useRef, useState } from 'react'
import type { Limites } from '../lib/omnitrend/ler'

export const CORES = ['#FFC20E', '#38bdf8', '#a78bfa', '#34d399', '#fb7185', '#f97316', '#e879f9', '#94a3b8']
export const L = 900
export const A = 300
export const M = { e: 52, d: 16, t: 14, b: 34 }

export function escala(max: number) {
  if (max <= 0) return { max: 1, passo: 0.2 }
  const bruto = max / 5
  const p = 10 ** Math.floor(Math.log10(bruto))
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * p).find((x) => x >= bruto)!
  return { max: Math.ceil((max * 1.05) / passo) * passo, passo }
}
export const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)).replace('.', ',')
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
