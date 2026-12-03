// Teste da v4: demonstração completa (?demo), saúde dos ativos e portal do cliente.
// Uso: node scripts/v4-demo-teste.mjs [url]   (servidor: npm run dev -- --port 5173)
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5173/'
const nav = await chromium.launch({ channel: 'msedge' })
const ctx = await nav.newContext({ viewport: { width: 1440, height: 950 } })
const pg = await ctx.newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
pg.on('dialog', (d) => d.accept())
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const trilho = (nome) => pg.locator(`aside button[aria-label="${nome}"]`)

// 1. abre a demonstração: monta a pasta fictícia e entra como administradora
await pg.goto(`${base}?demo`)
await pg.getByText('Bom dia, Ana.').or(pg.getByText('Boa tarde, Ana.')).or(pg.getByText('Boa noite, Ana.')).waitFor({ timeout: 60000 })
confere(await pg.locator('.faixa-demo').isVisible(), 'faixa da demonstração visível')
const dbs = await pg.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))
confere(dbs.includes('vibdocs-demo') && !dbs.includes('keyval-store'), `banco do navegador separado da demonstração (${dbs.join(', ')})`)

// 2. colegas online e selo da nuvem verde (eco simulado)
await pg.locator('.rostos-cartao').first().waitFor({ timeout: 15000 })
confere((await pg.locator('.rostos-cartao').count()) >= 2, 'colegas fictícios aparecem nos cartões das usinas')
await pg.locator('summary.selo-nuvem[title="Tudo salvo na nuvem"]').waitFor({ timeout: 20000 })
confere(true, 'selo da nuvem fica verde (eco respondido)')

// 3. visão da usina: Barreiro com uma área sem relatório no mês
await pg.locator('.cartao-usina', { hasText: 'Barreiro' }).click()
await pg.locator('.painel-usina table').waitFor({ timeout: 20000 })
const linhaUtl = await pg.locator('.painel-usina tr', { hasText: 'UTL' }).innerText()
confere(/Falta/.test(linhaUtl), `área UTL aparece como Falta (${linhaUtl.replace(/\s+/g, ' ')})`)
const linhaAci = await pg.locator('.painel-usina tr', { hasText: 'ACI' }).innerText()
confere(/Emitido/.test(linhaAci), 'área ACI emitida')

// 4. saúde dos ativos: índice, tabela e lançamento de resultado
await trilho('Saúde dos ativos').click()
await pg.locator('.tabela-saude tbody tr[data-tag]').first().waitFor({ timeout: 30000 })
const nLinhas = await pg.locator('.tabela-saude tbody tr[data-tag]').count()
confere(nLinhas === 22, `Barreiro: 22 equipamentos na tabela (${nLinhas})`)
const indiceUsina = Number(await pg.locator('.medidor-saude').first().getAttribute('data-indice'))
confere(indiceUsina > 0 && indiceUsina <= 100, `índice global de Barreiro (${indiceUsina})`)
const alvo = 'DEMO-ACI-030' // bomba de água: termografia entra
const indiceAntes = Number(await pg.locator(`tr[data-tag="${alvo}"] [data-indice]`).getAttribute('data-indice'))
await pg.locator(`tr[data-tag="${alvo}"] td[data-tecnica="termografia"] select`).selectOption('4')
await pg.waitForFunction(
  ([t, a]) => Number(document.querySelector(`tr[data-tag="${t}"] [data-indice]`)?.getAttribute('data-indice')) < a,
  [alvo, indiceAntes],
  { timeout: 10000 },
)
const indiceDepois = Number(await pg.locator(`tr[data-tag="${alvo}"] [data-indice]`).getAttribute('data-indice'))
confere(indiceDepois < indiceAntes, `termografia em alarme baixa o índice do equipamento (${indiceAntes} → ${indiceDepois})`)
const gravado = await pg.evaluate(async () => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
  const s = await (await (await d.getDirectoryHandle('VibDocs')).getDirectoryHandle('saude')).getDirectoryHandle('Barreiro')
  const nomes = []
  for await (const n of s.keys()) nomes.push(n)
  const ult = nomes.sort().at(-1)
  return JSON.parse(await (await (await s.getFileHandle(ult)).getFile()).text())
})
confere(gravado['DEMO-ACI-030']?.termografia?.cond === 4, 'resultado gravado em VibDocs/saude/Barreiro/{mês}.json')

// filtro por faixa
await pg.locator('button[aria-pressed]', { hasText: 'Crítico' }).click()
const faixas = await pg.locator('.tabela-saude tbody tr[data-tag]').evaluateAll((l) => l.map((x) => x.getAttribute('data-faixa')))
confere(faixas.length > 0 && faixas.every((f) => f === 'critico'), `filtro Crítico (${faixas.length} equipamentos)`)

await pg.getByRole('button', { name: 'Mostrar todos' }).click()

// critérios: mudar o peso muda o índice
await pg.getByRole('button', { name: 'Critérios e pesos' }).click()
const antesPeso = Number(await pg.locator(`tr[data-tag="${alvo}"] [data-indice]`).getAttribute('data-indice'))
await pg.getByLabel('Peso de Termografia para Bomba').fill('0')
await pg.getByRole('button', { name: 'Salvar critérios' }).click()
await pg.waitForFunction(
  ([t, a]) => Number(document.querySelector(`tr[data-tag="${t}"] [data-indice]`)?.getAttribute('data-indice')) > a,
  [alvo, antesPeso],
  { timeout: 10000 },
)
confere(true, 'peso 0 tira a termografia da conta e o índice volta a subir')

// 5. portal do cliente: troca de conta na faixa
await pg.locator('.faixa-demo select').selectOption('demo-diego')
await pg.locator('.portal-cliente').waitFor({ timeout: 20000 })
await pg.locator('.cartao-portal .medidor-saude').nth(2).waitFor({ timeout: 30000 })
confere((await pg.locator('.cartao-portal').count()) === 3, 'portal: três usinas com índice')
confere(!(await trilho('Saúde dos ativos').count()) && !(await trilho('Cadastros').count()) && !(await trilho('Relatórios').count()), 'cliente não vê saúde (edição), cadastros e busca')
await pg.locator('.item-atencao').first().waitFor({ timeout: 20000 })
confere((await pg.locator('.item-atencao').count()) > 0, `equipamentos em atenção (${await pg.locator('.item-atencao').count()})`)
await pg.locator('.item-atencao', { hasText: 'Recomendação:' }).first().waitFor({ timeout: 20000 })
confere(true, 'recomendação do relatório emitido aparece')
await pg.locator('.relatorios-emitidos li button').first().waitFor({ timeout: 20000 })
const nEmit = await pg.locator('.relatorios-emitidos li button').count()
confere(nEmit === 16, `Barreiro: 16 relatórios emitidos em 6 meses (${nEmit})`)
await pg.locator('.relatorios-emitidos li button').first().click()
await pg.locator('.leitor-cliente').waitFor({ timeout: 20000 })
confere(!(await pg.locator('main textarea, main input[type="text"]').count()), 'cliente abre o relatório emitido só para leitura (sem campos de edição)')
const lerAci = () =>
  pg.evaluate(async () => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
    let x = await d.getDirectoryHandle('VibDocs')
    for (const n of ['rascunhos', 'Barreiro']) x = await x.getDirectoryHandle(n)
    const anos = []
    for await (const n of x.keys()) anos.push(n)
    x = await x.getDirectoryHandle(anos.sort().at(-1))
    const meses = []
    for await (const n of x.keys()) meses.push(n)
    x = await (await x.getDirectoryHandle(meses.sort().at(-1))).getDirectoryHandle('ACI')
    return (await (await x.getFileHandle('relatorio.json')).getFile()).text()
  })
const aciAntes = await lerAci()
await pg.waitForTimeout(2500) // autosave de 1,5 s teria gravado
await pg.locator('button.trilho-item[title="Relatório"]').click()
const campo = pg.locator('main input[type="text"], main textarea').first()
if (await campo.count()) {
  await campo.click()
  await pg.keyboard.type('x')
}
await pg.waitForTimeout(2500)
confere((await lerAci()) === aciAntes, 'cliente não grava nada no relatório aberto')
await pg.keyboard.press('Control+k')
await pg.waitForTimeout(400)
confere(!(await pg.getByPlaceholder(/Buscar usina, área/).count()), 'Ctrl+K não abre a paleta para o cliente')

// 6. recomeçar apaga o que foi feito
await pg.locator('.faixa-demo select').selectOption('demo-ana')
await pg.waitForTimeout(800)
await Promise.all([pg.waitForEvent('load', { timeout: 30000 }), pg.locator('.faixa-demo button', { hasText: 'Recomeçar' }).click()])
await pg.locator('.faixa-demo').waitFor({ timeout: 60000 })
const depois = await pg.evaluate(async () => {
  const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
  const s = await (await (await d.getDirectoryHandle('VibDocs')).getDirectoryHandle('saude')).getDirectoryHandle('Barreiro')
  const nomes = []
  for await (const n of s.keys()) nomes.push(n)
  const ult = nomes.sort().at(-1)
  const reg = JSON.parse(await (await (await s.getFileHandle(ult)).getFile()).text())
  const cfg = JSON.parse(await (await (await (await (await d.getDirectoryHandle('VibDocs')).getDirectoryHandle('config')).getFileHandle('saude-criterios.json')).getFile()).text())
  return { termo: reg['DEMO-ACI-030']?.termografia?.cond, pesoMudado: cfg.tipos.find((t) => t.id === 'bomba').pesos.termografia !== 15 }
})
confere(depois.termo !== 4 && !depois.pesoMudado, `recomeçar volta aos dados originais (${JSON.stringify(depois)})`)

// chaves do navegador da demonstração têm prefixo próprio (não mexem na sessão real)
const chaves = await pg.evaluate(() => Object.keys(Object.getPrototypeOf(localStorage) && { ...localStorage }))
confere(chaves.length > 0 && chaves.every((k) => k.startsWith('vibdocs-demo:')), `localStorage da demo com prefixo (${chaves.join(', ')})`)

// "Trocar fonte de dados" sai da demonstração (nunca usa a pasta real com ?demo)
await pg.locator('aside details summary').last().click()
await pg.getByRole('button', { name: 'Trocar fonte de dados' }).click()
for (let i = 0; i < 30 && pg.url().includes('demo'); i++) await pg.waitForTimeout(500)
confere(!pg.url().includes('demo'), `trocar a fonte sai da demonstração (${pg.url()})`)

// 7. a demonstração antiga continua (testes de PDF/Word)
await pg.goto(`${base}?demo=simples`)
await pg.getByText('DEMO-AAA').first().waitFor({ timeout: 20000 })
confere(true, '?demo=simples abre a demonstração de uma área')

confere(!erros.length, `sem erros na página ${erros.join(' | ')}`)
await nav.close()
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok')
process.exitCode = falhas ? 1 : 0
