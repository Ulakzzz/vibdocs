// Marcações nas imagens da anomalia (seta, círculo, retângulo, texto curto), guardadas como vetores em % da imagem.
// A foto original nunca muda: as marcas são desenhadas por cima na prévia (SVG) e queimadas no canvas do Word.
// formaDaMarca é a única conta de geometria, usada pelos dois desenhos para ficarem iguais.

export type TipoMarca = 'seta' | 'circulo' | 'retangulo' | 'texto'
export type CorMarca = 'vermelho' | 'amarelo'
export interface Marca {
  id: string
  tipo: TipoMarca
  cor: CorMarca
  /** em % da largura/altura da imagem (0–100); o texto usa só x1, y1 (canto de cima à esquerda) */
  x1: number
  y1: number
  x2: number
  y2: number
  texto?: string
}

export const CORES_MARCA: Record<CorMarca, string> = { vermelho: '#e11d1d', amarelo: '#facc15' }
export const TEXTO_MAX = 40

export type Forma =
  | { tipo: 'seta'; linha: number[]; ponta: number[][]; traco: number }
  | { tipo: 'retangulo'; x: number; y: number; l: number; a: number; traco: number }
  | { tipo: 'elipse'; cx: number; cy: number; rx: number; ry: number; traco: number }
  | { tipo: 'texto'; x: number; y: number; texto: string; tamanho: number }

const r2 = (v: number) => Math.round(v * 100) / 100
const lim = (v: number) => Math.min(100, Math.max(0, Number.isFinite(v) ? v : 0))

export function limitarMarca(m: Marca): Marca {
  return { ...m, x1: lim(m.x1), y1: lim(m.y1), x2: lim(m.x2), y2: lim(m.y2), ...(m.texto !== undefined ? { texto: m.texto.slice(0, TEXTO_MAX) } : {}) }
}

/** Geometria em pixels de uma imagem W × H. */
export function formaDaMarca(m: Marca, W: number, H: number): Forma {
  const lado = Math.max(W, H)
  const traco = Math.max(2, Math.round(lado * 0.006))
  const x1 = (m.x1 / 100) * W
  const y1 = (m.y1 / 100) * H
  const x2 = (m.x2 / 100) * W
  const y2 = (m.y2 / 100) * H
  if (m.tipo === 'texto') return { tipo: 'texto', x: r2(x1), y: r2(y1), texto: m.texto ?? '', tamanho: Math.max(12, Math.round(lado * 0.045)) }
  if (m.tipo === 'seta') {
    const comp = Math.hypot(x2 - x1, y2 - y1) || 1
    const ux = (x2 - x1) / comp
    const uy = (y2 - y1) / comp
    const cab = Math.min(comp, traco * 3.5) // comprimento da ponta
    const meia = traco * 2 // meia largura da ponta
    const bx = x2 - ux * cab
    const by = y2 - uy * cab
    return {
      tipo: 'seta',
      traco,
      linha: [r2(x1), r2(y1), r2(bx), r2(by)],
      ponta: [
        [r2(x2), r2(y2)],
        [r2(bx + uy * meia), r2(by - ux * meia)],
        [r2(bx - uy * meia), r2(by + ux * meia)],
      ],
    }
  }
  const x = Math.min(x1, x2)
  const y = Math.min(y1, y2)
  const l = Math.abs(x2 - x1)
  const a = Math.abs(y2 - y1)
  if (m.tipo === 'circulo') return { tipo: 'elipse', cx: r2(x + l / 2), cy: r2(y + a / 2), rx: r2(l / 2), ry: r2(a / 2), traco }
  return { tipo: 'retangulo', x: r2(x), y: r2(y), l: r2(l), a: r2(a), traco }
}

/** Queima as marcas num canvas: a imagem W×H foi desenhada em (dx, dy) com tamanho (dl, da). */
export function desenharMarcas(g: CanvasRenderingContext2D, marcas: Marca[] | undefined, W: number, H: number, dx: number, dy: number, dl: number, da: number) {
  if (!marcas?.length) return
  g.save()
  g.translate(dx, dy)
  g.scale(dl / W, da / H)
  for (const m of marcas) {
    const f = formaDaMarca(limitarMarca(m), W, H)
    const cor = CORES_MARCA[m.cor] ?? CORES_MARCA.vermelho
    g.strokeStyle = cor
    g.fillStyle = cor
    g.lineCap = 'round'
    g.lineJoin = 'round'
    if (f.tipo === 'texto') {
      g.font = `700 ${f.tamanho}px Arial, sans-serif`
      g.textBaseline = 'top'
      g.lineWidth = Math.max(2, f.tamanho / 7)
      g.strokeStyle = '#111'
      g.strokeText(f.texto, f.x, f.y)
      g.fillText(f.texto, f.x, f.y)
      continue
    }
    g.lineWidth = f.traco
    g.beginPath()
    if (f.tipo === 'seta') {
      g.moveTo(f.linha[0], f.linha[1])
      g.lineTo(f.linha[2], f.linha[3])
      g.stroke()
      g.beginPath()
      g.moveTo(f.ponta[0][0], f.ponta[0][1])
      g.lineTo(f.ponta[1][0], f.ponta[1][1])
      g.lineTo(f.ponta[2][0], f.ponta[2][1])
      g.closePath()
      g.fill()
    } else if (f.tipo === 'elipse') {
      g.ellipse(f.cx, f.cy, Math.max(0.5, f.rx), Math.max(0.5, f.ry), 0, 0, Math.PI * 2)
      g.stroke()
    } else {
      g.strokeRect(f.x, f.y, f.l, f.a)
    }
  }
  g.restore()
}
