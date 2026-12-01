// Títulos do modelo do Word: achar o título de verdade (não um texto corrido que cite as mesmas palavras)
// e refazer os números digitados ("4.1", "5.") só quando mudam.

/** Parágrafo curto, só com (número opcional +) o título: "4.2 Equipe Técnica", "Condição dos equipamentos da rota". */
export function ehTitulo(texto: string, re: RegExp): boolean {
  const t = texto.trim()
  if (!t || t.length > 70) return false
  const sem = t.replace(/^\d+(\.\d+)*\.?\s*/, '')
  const m = sem.match(re)
  return !!m && m.index === 0
}

/** Texto com o novo número no lugar do atual, ou undefined se o número já é esse. */
export function novoPrefixo(texto: string, novo: string): string | undefined {
  const m = texto.match(/^(\s*)(\d+(?:\.\d+)?\.?)/)
  if (!m || m[2] === novo) return undefined
  return m[1] + novo + texto.slice(m[0].length)
}
