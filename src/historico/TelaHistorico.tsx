// Aba Histórico: o site Histórico Preditivo inteiro dentro do VibDocs (1:1, sempre a versão publicada) e,
// ao lado, a busca rápida por equipamento que o VibDocs já tinha (usada a partir da página da anomalia).
// O site fica montado (só escondido) ao trocar de aba ou de tela: não recarrega nem perde o que estava aberto nele.
import { useEffect, useState } from 'react'
import { Abas } from '../editor/campos'
import { SITE_HISTORICO } from '../lib/historicoPreditivo'
import { HistoricoPreditivo } from './HistoricoPreditivo'

type Aba = 'site' | 'busca'

/** n muda a cada pedido; com busca → abre a busca naquele equipamento; sem busca → abre o site completo. */
export interface PedidoHistorico {
  n: number
  busca: string
  sugestoes: string[]
}

export function TelaHistorico({ pedido }: { pedido: PedidoHistorico }) {
  const [aba, setAba] = useState<Aba>(pedido.busca || pedido.sugestoes.length ? 'busca' : 'site')
  const [carregou, setCarregou] = useState(false)
  useEffect(() => setAba(pedido.busca || pedido.sugestoes.length ? 'busca' : 'site'), [pedido])
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha px-6 py-2">
        <Abas
          ativa={aba}
          mudar={setAba}
          itens={[
            ['site', 'Site completo'],
            ['busca', 'Busca por equipamento'],
          ]}
        />
        <span className="text-xs text-cinza">
          {local && 'Em teste local, escolher pasta e baixar arquivos só funcionam em nova aba. '}
          <a className="underline decoration-sinal decoration-2 underline-offset-4" href={SITE_HISTORICO} target="_blank" rel="noreferrer">
            abrir em nova aba ↗
          </a>
        </span>
      </div>
      <div className="relative min-h-0 flex-1" hidden={aba !== 'site'}>
        {!carregou && <p className="absolute inset-x-0 top-8 z-10 text-center text-sm text-cinza">Carregando o Histórico Preditivo…</p>}
        <iframe
          title="Histórico Preditivo"
          src={SITE_HISTORICO}
          className="historico-quadro"
          style={{ opacity: carregou ? 1 : 0 }}
          onLoad={() => setCarregou(true)}
          allow="clipboard-read; clipboard-write; fullscreen"
        />
      </div>
      {aba === 'busca' && (
        <div className="min-h-0 flex-1 overflow-auto">
          <HistoricoPreditivo key={pedido.n} buscaInicial={pedido.busca} sugestoes={pedido.sugestoes} />
        </div>
      )}
    </div>
  )
}
