// Marcações desenhadas por cima de uma imagem, em SVG. O viewBox é o tamanho natural da imagem e o
// preserveAspectRatio repete o object-fit da <img> (contain = meet, cover = slice): as marcas caem no mesmo ponto da foto.
import type { PointerEvent as PE } from 'react'
import { CORES_MARCA, formaDaMarca, limitarMarca, type Marca } from '../lib/marcas'

export function MarcasSvg(p: {
  marcas: Marca[]
  W: number
  H: number
  ajuste?: 'conter' | 'preencher'
  className?: string
  selecionada?: string
  selecionar?: (id: string) => void
  onPointerDown?: (ev: PE<SVGSVGElement>) => void
  onPointerMove?: (ev: PE<SVGSVGElement>) => void
  onPointerUp?: (ev: PE<SVGSVGElement>) => void
}) {
  const { W, H } = p
  return (
    <svg
      className={p.className ?? 'marcas-svg'}
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio={p.ajuste === 'preencher' ? 'xMidYMid slice' : 'xMidYMid meet'}
      aria-hidden={p.selecionar ? undefined : true}
      onPointerDown={p.onPointerDown}
      onPointerMove={p.onPointerMove}
      onPointerUp={p.onPointerUp}
    >
      {p.marcas.map((m) => {
        const f = formaDaMarca(limitarMarca(m), W, H)
        const cor = CORES_MARCA[m.cor] ?? CORES_MARCA.vermelho
        const sel = p.selecionada === m.id
        const props = {
          'data-marca': m.id,
          'data-tipo': m.tipo,
          className: sel ? 'marca selecionada' : 'marca',
          onPointerDown: p.selecionar
            ? (ev: PE) => {
                ev.stopPropagation()
                p.selecionar!(m.id)
              }
            : undefined,
        }
        if (f.tipo === 'texto')
          return (
            <text
              key={m.id}
              {...props}
              x={f.x}
              y={f.y}
              fontSize={f.tamanho}
              fontWeight={700}
              fontFamily="Arial, sans-serif"
              dominantBaseline="hanging"
              fill={cor}
              stroke="#111"
              strokeWidth={Math.max(2, f.tamanho / 7)}
              paintOrder="stroke"
            >
              {f.texto}
            </text>
          )
        if (f.tipo === 'seta')
          return (
            <g key={m.id} {...props}>
              <line x1={f.linha[0]} y1={f.linha[1]} x2={f.linha[2]} y2={f.linha[3]} stroke={cor} strokeWidth={f.traco} strokeLinecap="round" />
              <polygon points={f.ponta.map((q) => q.join(',')).join(' ')} fill={cor} />
            </g>
          )
        if (f.tipo === 'elipse') return <ellipse key={m.id} {...props} cx={f.cx} cy={f.cy} rx={f.rx} ry={f.ry} fill="none" stroke={cor} strokeWidth={f.traco} />
        return <rect key={m.id} {...props} x={f.x} y={f.y} width={f.l} height={f.a} fill="none" stroke={cor} strokeWidth={f.traco} />
      })}
    </svg>
  )
}
