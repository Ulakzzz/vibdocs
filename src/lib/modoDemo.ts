// Modo demonstração (?demo na URL). Importado ANTES de tudo em main.tsx: troca o banco do navegador (IndexedDB)
// por um só da demonstração, para que rascunhos, imagens, configurações e a pasta lembrada da demonstração nunca
// se misturem com os dados reais de quem usa o VibDocs no mesmo navegador.
export const DEMO = typeof location !== 'undefined' && new URLSearchParams(location.search).has('demo')
/** ?demo=simples: a demonstração antiga (uma área, sem pasta), usada pelos testes de PDF/Word. */
export const DEMO_SIMPLES = DEMO && new URLSearchParams(location.search).get('demo') === 'simples'
export const DEMO_COMPLETA = DEMO && !DEMO_SIMPLES

export const BANCO_DEMO = 'vibdocs-demo'

// localStorage/sessionStorage também: sessão, ART da usina, nº de meses… da demonstração ficam com prefixo próprio
if (DEMO && typeof Storage !== 'undefined') {
  const P = Storage.prototype
  const chave = (k: string) => `vibdocs-demo:${k}`
  const { getItem, setItem, removeItem } = P
  P.getItem = function (k: string) {
    return getItem.call(this, chave(k))
  }
  P.setItem = function (k: string, v: string) {
    setItem.call(this, chave(k), v)
  }
  P.removeItem = function (k: string) {
    removeItem.call(this, chave(k))
  }
}

if (DEMO && typeof indexedDB !== 'undefined') {
  const abrir = indexedDB.open.bind(indexedDB)
  indexedDB.open = (nome: string, versao?: number) => abrir(nome === 'keyval-store' ? BANCO_DEMO : nome, versao)
}
