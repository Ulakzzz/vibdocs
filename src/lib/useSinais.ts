// Liga os sinais de presença e o eco da nuvem enquanto o site está aberto (montado uma vez no App).
// Presença: a cada 60 s e quando a pessoa muda de lugar. Pedido de eco: ao abrir e a cada 10 min.
// Leitura dos outros e do eco: a cada 60 s (ou já, com o evento "vibdocs:sinais").
// Aba escondida há mais de 5 min: para de gravar até a pessoa voltar.
import { useEffect, useRef, useState } from 'react'
import { chaveSinal, estadoSelo, gravarPedido, gravarSinal, idDoComputador, lerEco, lerSinais, online, type Eco, type EstadoSelo, type Pedido, type Sinal } from './sinais'
import type { Usuario } from './usuarios'

const MIN = 60000

export function useSinais(p: {
  raiz?: FileSystemDirectoryHandle
  usuario?: Usuario
  usina?: string
  area?: string
  onde: string
}): { outros: Sinal[]; selo: EstadoSelo; erroGravar: boolean } {
  const { raiz, usuario, usina, area, onde } = p
  const [todos, setTodos] = useState<Sinal[]>([])
  const [eco, setEco] = useState<Eco>()
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [erroGravar, setErroGravar] = useState(false)
  const [agora, setAgora] = useState(() => Date.now())
  const escondidoDesde = useRef<number | undefined>(undefined)
  const lugar = useRef({ usina, area, onde })
  lugar.current = { usina, area, onde }

  const ativo = !!raiz && !!usuario
  // um arquivo por pessoa e por computador: dois PCs da mesma pessoa não se confundem
  const chave = usuario ? chaveSinal(usuario.id, idDoComputador()) : ''
  const parado = () => escondidoDesde.current !== undefined && Date.now() - escondidoDesde.current > 5 * MIN

  // presença
  useEffect(() => {
    if (!ativo) return
    let vivo = true
    const enviar = async () => {
      if (parado()) return
      const l = lugar.current
      try {
        await gravarSinal(raiz, {
          id: usuario.id,
          nome: usuario.nome,
          papel: usuario.papel,
          usina: l.usina,
          area: l.area,
          onde: l.onde,
          enviadoEm: new Date().toISOString(),
        }, chave)
        if (vivo) setErroGravar(false)
      } catch {
        if (vivo) setErroGravar(true)
      }
    }
    const t0 = setTimeout(enviar, 2000) // mudou de lugar: espera 2 s (evita gravar a cada clique)
    const t = setInterval(enviar, MIN)
    return () => {
      vivo = false
      clearTimeout(t0)
      clearInterval(t)
    }
  }, [ativo, raiz, usuario, chave, usina, area, onde])

  // pedido de eco
  useEffect(() => {
    if (!ativo) return
    setPedidos([])
    let vivo = true
    const pedir = async () => {
      if (parado()) return
      const ped: Pedido = { id: chave, seq: Date.now(), enviadoEm: new Date().toISOString() }
      try {
        await gravarPedido(raiz, ped)
      } catch {
        /* não gravou: o pedido conta mesmo assim, para o selo ficar âmbar se continuar sem resposta */
      }
      if (vivo) setPedidos((l) => [...l.slice(-11), ped])
    }
    void pedir()
    const t = setInterval(pedir, 10 * MIN)
    window.addEventListener('vibdocs:pedir', pedir)
    return () => {
      vivo = false
      clearInterval(t)
      window.removeEventListener('vibdocs:pedir', pedir)
    }
  }, [ativo, raiz, usuario, chave])

  // leitura dos outros e do eco
  useEffect(() => {
    if (!ativo) return
    let vivo = true
    const ler = async () => {
      const [s, e] = await Promise.all([lerSinais(raiz).catch(() => []), lerEco(raiz, chave)])
      if (!vivo) return
      setTodos(s)
      setEco(e)
      setAgora(Date.now())
    }
    void ler()
    const t = setInterval(ler, MIN)
    window.addEventListener('vibdocs:sinais', ler)
    return () => {
      vivo = false
      clearInterval(t)
      window.removeEventListener('vibdocs:sinais', ler)
    }
  }, [ativo, raiz, usuario, chave])

  // aba escondida
  useEffect(() => {
    const mudou = () => {
      if (document.visibilityState === 'hidden') escondidoDesde.current = Date.now()
      else {
        const voltou = parado()
        escondidoDesde.current = undefined
        if (voltou) {
          // voltou depois de muito tempo: prova nova já (o verde antigo não vale mais)
          window.dispatchEvent(new Event('vibdocs:pedir'))
          window.dispatchEvent(new Event('vibdocs:sinais'))
        }
      }
    }
    document.addEventListener('visibilitychange', mudou)
    return () => document.removeEventListener('visibilitychange', mudou)
  }, [])

  if (!ativo) return { outros: [], selo: 'oculto', erroGravar: false }
  return { outros: online(todos, usuario.id, agora), selo: estadoSelo({ pasta: true, pedidos, eco, agora }), erroGravar }
}
