// Teste do GUT por falha: duas partes, dois GUTs (um por linha abaixo do quadro); opção de pôr cada GUT na situação observada.
// Uso: node scripts/v2-gut-teste.mjs [url]
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:5173/?demo=simples'
const nav = await chromium.launch({ channel: 'msedge' })
const pg = await nav.newPage({ viewport: { width: 1500, height: 1000 } })
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const nb = (s) => s.replace(/ /g, ' ')

await pg.goto(url)
await pg.waitForSelector('.so-impressao .pagina', { state: 'attached', timeout: 20000 })
await pg.getByRole('tab', { name: /^Anomalias/ }).click()
await pg.getByRole('button', { name: 'Adicionar parte' }).click()
await pg.waitForTimeout(400)
const blocos = pg.locator('section.gut-lista section.gut')
confere((await blocos.count()) === 2, `um bloco de GUT por parte (${await blocos.count()})`)

const preencher = async (i, modo, notas) => {
  const b = blocos.nth(i)
  const calc = b.getByRole('button', { name: 'Calcular GUT' })
  if (await calc.count()) await calc.click()
  await b.getByRole('button', { name: /Modo de falha/ }).click()
  await pg.locator('li[role=option]', { hasText: modo }).first().click()
  for (const [grupo, n] of notas) await b.getByRole('radiogroup', { name: grupo, exact: true }).getByRole('radio', { name: n, exact: true }).click()
}
await preencher(0, 'Desalinhamento', [['G', '3'], ['U', '4'], ['T', '5']])
await preencher(1, 'Cavitação', [['G', '2'], ['U', '2'], ['T', '2']])
await pg.waitForTimeout(600)
const quadro = (await pg.locator('.so-impressao .anom-gut').allTextContents()).map(nb)
confere(quadro.length === 2 && quadro[0].startsWith('GUT (Desalinhamento)') && quadro[1].startsWith('GUT (Cavitação)'), `dois GUTs abaixo do quadro: ${JSON.stringify(quadro)}`)

// opção: GUT abaixo de cada modo de falha, na situação observada
await pg.getByRole('tab', { name: /^Relatório/ }).click()
await pg.getByRole('radio', { name: /Abaixo de cada modo de falha/ }).check()
await pg.waitForTimeout(600)
confere((await pg.locator('.so-impressao .anom-gut').count()) === 0, 'nada abaixo do quadro com a opção ligada')
const situacao = nb((await pg.locator('.so-impressao .pg-anom .caixa-modelo').allTextContents()).join(' | '))
confere(situacao.includes('GUT (Desalinhamento)') && situacao.includes('(G:2) x (U:2) x (T:2) = 8'), 'cada GUT aparece na situação observada')
confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
