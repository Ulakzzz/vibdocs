// Fluxos do Power Automate que atualizam bancos e planilhas (VibDocs/config/fluxos.json).
export interface Fluxo {
  nome: string
  url: string // página do fluxo no Power Automate (onde se clica "Executar")
}

/** Só links do Power Automate, sem linhas vazias. */
export const fluxosValidos = (l: Fluxo[]) =>
  l.map((f) => ({ nome: f.nome.trim(), url: f.url.trim() })).filter((f) => f.nome && /^https:\/\/(make\.powerautomate\.com|[a-z0-9-]+\.flow\.microsoft\.com)\//i.test(f.url))
