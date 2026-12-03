// Editor de marcações da imagem: seta, círculo, retângulo e texto curto, em vermelho ou amarelo.
// Trabalha numa cópia: "Salvar" grava as marcas no relatório, "Cancelar" (ou Esc) descarta. A imagem nunca é alterada.
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import { urlImagem } from '../lib/imagens'
import { CORES_MARCA, limitarMarca, TEXTO_MAX, type CorMarca, type Marca, type TipoMarca } from '../lib/marcas'
import { novoId, type ImagemRef } from '../lib/relatorio'
import { MarcasSvg } from '../report/MarcasSvg'
import { btn, btnMini } from './campos'

const FERRAMENTAS: [TipoMarca, string][] = [
  ['seta', 'Seta'],
  ['circulo', 'Círculo'],
  ['retangulo', 'Retângulo'],
  ['texto', 'Texto'],
]
const CORES: [CorMarca, string][] = [
  ['vermelho', 'Vermelho'],
  ['amarelo', 'Amarelo'],
]
const MINIMO = 1 // % — arrasto menor que isso é um clique, não vira marca

export function EditorMarcas(p: { img: ImagemRef; salvar: (marcas: Marca[]) => void; fechar: () => void }) {
  const [url, setUrl] = useState<string>()
  const [tam, setTam] = useState<{ W: number; H: number }>()
  const [marcas, setMarcas] = useState<Marca[]>(p.img.marcas ?? [])
  const [passado, setPassado] = useState<Marca[][]>([])
  const [ferramenta, setFerramenta] = useState<TipoMarca>('seta')
  const [cor, setCor] = useState<CorMarca>('vermelho')
  const [texto, setTexto] = useState('')
  const [selecionada, setSelecionada] = useState<string>()
  const [rascunho, setRascunho] = useState<Marca>()
  const svg = useRef<SVGSVGElement | null>(null)

  useEffect(() => {
    urlImagem(p.img.id).then(setUrl)
  }, [p.img.id])

  const mudar = (novas: Marca[]) => {
    setPassado((h) => [...h, marcas])
    setMarcas(novas)
  }
  const desfazer = () => {
    if (!passado.length) return
    setMarcas(passado.at(-1)!)
    setPassado((h) => h.slice(0, -1))
    setSelecionada(undefined)
  }
  const remover = () => {
    if (!selecionada) return
    mudar(marcas.filter((m) => m.id !== selecionada))
    setSelecionada(undefined)
  }
  const escolherCor = (c: CorMarca) => {
    setCor(c)
    if (selecionada) mudar(marcas.map((m) => (m.id === selecionada ? { ...m, cor: c } : m)))
  }

  // fechar sem salvar (clique fora ou Esc): pergunta antes se houve mudança; o botão Cancelar descarta direto
  const sair = () => {
    if (passado.length && !confirm('Descartar as marcas feitas agora?')) return
    p.fechar()
  }

  // teclado (na captura, antes dos atalhos do app: Ctrl+Z aqui não desfaz o relatório):
  // Esc fecha (ou limpa o texto), Ctrl+Z desfaz, Delete remove a selecionada (fora do campo de texto)
  const atalhos = useRef({ desfazer, remover, sair })
  atalhos.current = { desfazer, remover, sair }
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const noCampo = (e.target as HTMLElement)?.tagName === 'INPUT'
      const k = e.key.toLowerCase()
      if (e.key === 'Escape') {
        if (noCampo && (e.target as HTMLInputElement).value) setTexto('')
        else atalhos.current.sair()
      } else if ((e.ctrlKey || e.metaKey) && (k === 'z' || k === 'y' || k === 'k')) {
        if (k === 'z' && !noCampo) atalhos.current.desfazer()
        if (k !== 'z' || !noCampo) e.preventDefault()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !noCampo) atalhos.current.remover()
      else return
      e.stopImmediatePropagation()
    }
    addEventListener('keydown', tecla, true)
    return () => removeEventListener('keydown', tecla, true)
  }, [])

  // ponto do ponteiro em % da imagem (o SVG tem viewBox = tamanho natural)
  const ponto = (ev: PE<SVGSVGElement>) => {
    const el = svg.current ?? (ev.currentTarget as SVGSVGElement)
    const ctm = el.getScreenCTM()
    if (!ctm || !tam) return { x: 0, y: 0 }
    const q = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(ctm.inverse())
    return { x: (q.x / tam.W) * 100, y: (q.y / tam.H) * 100 }
  }
  const baixar = (ev: PE<SVGSVGElement>) => {
    svg.current = ev.currentTarget
    setSelecionada(undefined)
    const { x, y } = ponto(ev)
    if (ferramenta === 'texto') {
      const t = texto.trim()
      if (t) mudar([...marcas, limitarMarca({ id: novoId(), tipo: 'texto', cor, x1: x, y1: y, x2: x, y2: y, texto: t })])
      return
    }
    ev.currentTarget.setPointerCapture(ev.pointerId)
    setRascunho({ id: novoId(), tipo: ferramenta, cor, x1: x, y1: y, x2: x, y2: y })
  }
  const mover = (ev: PE<SVGSVGElement>) => {
    if (!rascunho) return
    const { x, y } = ponto(ev)
    setRascunho({ ...rascunho, x2: x, y2: y })
  }
  const soltar = () => {
    if (!rascunho) return
    const m = limitarMarca(rascunho)
    if (Math.hypot(m.x2 - m.x1, m.y2 - m.y1) >= MINIMO) mudar([...marcas, m])
    setRascunho(undefined)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 backdrop-blur-[2px]" onMouseDown={sair}>
      <section
        className="editor-marcas surgir flex max-h-full w-full max-w-5xl flex-col overflow-hidden rounded-[18px] border border-linha bg-elevada shadow-[var(--t-sombra)]"
        role="dialog"
        aria-modal="true"
        aria-label="Marcar imagem"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-center gap-2 border-b border-linha px-4 py-2.5">
          <h2 className="titulo mr-2 text-base">Marcar imagem</h2>
          <div className="flex gap-1" role="group" aria-label="Ferramenta">
            {FERRAMENTAS.map(([id, nome]) => (
              <button key={id} type="button" className={`${btnMini} ${ferramenta === id ? 'ativo' : ''}`} aria-pressed={ferramenta === id} onClick={() => setFerramenta(id)}>
                {nome}
              </button>
            ))}
          </div>
          {ferramenta === 'texto' && (
            <input
              className="campo w-44 py-1 text-xs"
              aria-label="Texto da marca"
              placeholder="Texto curto, depois clique na imagem"
              maxLength={TEXTO_MAX}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
            />
          )}
          <div className="flex gap-1" role="group" aria-label="Cor">
            {CORES.map(([id, nome]) => (
              <button
                key={id}
                type="button"
                className={`marca-cor ${cor === id ? 'ativo' : ''}`}
                style={{ background: CORES_MARCA[id] }}
                aria-pressed={cor === id}
                aria-label={nome}
                title={nome}
                onClick={() => escolherCor(id)}
              />
            ))}
          </div>
          <button type="button" className={btnMini} disabled={!passado.length} onClick={desfazer}>
            Desfazer
          </button>
          <button type="button" className={btnMini} disabled={!selecionada} onClick={remover}>
            Remover marca
          </button>
          <span className="ml-auto flex gap-2">
            <button type="button" className={btn} onClick={p.fechar}>
              Cancelar
            </button>
            <button type="button" className="bt bt-pri" onClick={() => p.salvar(marcas)}>
              Salvar
            </button>
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-auto bg-[#1b1b1b] p-4">
          {url && (
            <div className="relative mx-auto w-fit">
              <img
                src={url}
                alt={p.img.nome}
                draggable={false}
                className="block max-h-[70vh] max-w-full select-none"
                onLoad={(ev) => setTam({ W: ev.currentTarget.naturalWidth, H: ev.currentTarget.naturalHeight })}
              />
              {tam && (
                <MarcasSvg
                  className="marcas-tela"
                  marcas={rascunho ? [...marcas, rascunho] : marcas}
                  W={tam.W}
                  H={tam.H}
                  selecionada={selecionada}
                  selecionar={setSelecionada}
                  onPointerDown={baixar}
                  onPointerMove={mover}
                  onPointerUp={soltar}
                />
              )}
            </div>
          )}
        </div>
        <p className="border-t border-linha px-4 py-2 text-xs text-cinza">
          Arraste na imagem para desenhar. Clique numa marca para escolher (e trocar a cor ou remover). Ctrl+Z desfaz; Esc cancela. A imagem
          original não é alterada.
        </p>
      </section>
    </div>
  )
}
