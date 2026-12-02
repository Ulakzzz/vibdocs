// Aba Histórico: o site Histórico Preditivo inteiro dentro do VibDocs (1:1, sempre a versão publicada) e,
// ao lado, a busca rápida por equipamento que o VibDocs já tinha (usada a partir da página da anomalia).
import { useState } from 'react'
import { Abas } from '../editor/campos'
import { SITE_HISTORICO } from '../lib/historicoPreditivo'
import { HistoricoPreditivo } from './HistoricoPreditivo'

type Aba = 'site' | 'busca'

export function TelaHistorico({ buscaInicial = '', sugestoes = [] }: { buscaInicial?: string; sugestoes?: string[] }) {
  // vindo da anomalia (com equipamento para buscar), abre direto na busca
  const [aba, setAba] = useState<Aba>(buscaInicial || sugestoes.length ? 'busca' : 'site')
  const [carregou, setCarregou] = useState(false)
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
        <a className="text-xs underline decoration-sinal decoration-2 underline-offset-4" href={SITE_HISTORICO} target="_blank" rel="noreferrer">
          abrir em nova aba ↗
        </a>
      </div>
      {aba === 'site' ? (
        <div className="relative min-h-0 flex-1">
          {!carregou && <p className="absolute inset-x-0 top-8 text-center text-sm text-cinza">Carregando o Histórico Preditivo…</p>}
          <iframe
            title="Histórico Preditivo"
            src={SITE_HISTORICO}
            className="historico-quadro"
            onLoad={() => setCarregou(true)}
            allow="clipboard-read; clipboard-write; fullscreen"
          />
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-auto">
          <HistoricoPreditivo buscaInicial={buscaInicial} sugestoes={sugestoes} />
        </div>
      )}
    </div>
  )
}
