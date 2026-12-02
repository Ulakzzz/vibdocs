// Aba Histórico: o site Histórico Preditivo inteiro dentro do VibDocs (1:1, sempre a versão publicada).
// O site fica montado (só escondido) ao trocar de tela: não recarrega nem perde o que estava aberto nele.
import { useState } from 'react'
import { SITE_HISTORICO } from '../lib/historicoPreditivo'

export function TelaHistorico() {
  const [carregou, setCarregou] = useState(false)
  const local = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-linha px-6 py-2">
        <h1 className="titulo text-base">Histórico preditivo</h1>
        <span className="text-xs text-cinza">
          {local && 'Em teste local, escolher pasta e baixar arquivos só funcionam em nova aba. '}
          <a className="underline decoration-sinal decoration-2 underline-offset-4" href={SITE_HISTORICO} target="_blank" rel="noreferrer">
            abrir em nova aba ↗
          </a>
        </span>
      </div>
      <div className="relative min-h-0 flex-1">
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
    </div>
  )
}
