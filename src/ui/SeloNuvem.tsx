// Selo "salvo na nuvem" no trilho: verde quando o eco do SharePoint volta, âmbar quando este PC parou de enviar.
import type { EstadoSelo } from '../lib/sinais'

const TEXTO: Record<Exclude<EstadoSelo, 'oculto'>, string> = {
  verificando: 'Verificando se o que você salva chega à nuvem…',
  ok: 'Tudo salvo na nuvem',
  parado: 'Seu PC não está enviando para a nuvem',
}

export function SeloNuvem({ estado, erroGravar }: { estado: EstadoSelo; erroGravar: boolean }) {
  if (estado === 'oculto') return null
  const classe = estado === 'ok' ? 'ok' : estado === 'parado' ? 'parado' : 'verificando'
  return (
    <details className="relative">
      <summary className={`trilho-item selo-nuvem selo-${classe} cursor-pointer list-none`} title={TEXTO[estado]}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4 4 0 0 1-.5 8.5H7z" />
        </svg>
        <span className="selo-ponto" aria-hidden />
        <span className="sr-only">{estado === 'ok' ? 'salvo na nuvem' : estado === 'parado' ? 'seu PC não está enviando' : 'verificando…'}</span>
      </summary>
      <div className="surgir absolute bottom-0 left-full z-40 ml-3 w-72 rounded-[14px] border border-linha bg-elevada p-3 text-sm shadow-[var(--t-sombra)]">
        <div className="font-semibold">{TEXTO[estado]}</div>
        {estado === 'ok' && <p className="mt-1 text-xs text-cinza">A nuvem respondeu ao último aviso deste computador. O que você salva está chegando ao SharePoint.</p>}
        {estado === 'verificando' && (
          <p className="mt-1 text-xs text-cinza">O VibDocs mandou um aviso para a nuvem e espera a resposta (leva alguns minutos). Pode continuar trabalhando.</p>
        )}
        {estado === 'parado' && (
          <div className="mt-1 space-y-1.5 text-xs">
            <p>Há mais de 20 minutos a nuvem não responde. O que você salvar fica só neste computador até o OneDrive voltar.</p>
            <ol className="list-decimal space-y-1 pl-4 text-cinza">
              <li>Clique na nuvem do OneDrive perto do relógio › engrenagem › Pausar sincronização, e depois Retomar.</li>
              <li>Se não voltar, feche o OneDrive (Sair) e abra de novo pelo menu Iniciar.</li>
              <li>Ainda assim? Reinicie o computador.</li>
            </ol>
          </div>
        )}
        {erroGravar && <p className="mt-2 text-xs text-cinza">Não foi possível gravar o aviso de presença na pasta. Tentando de novo a cada minuto.</p>}
      </div>
    </details>
  )
}
