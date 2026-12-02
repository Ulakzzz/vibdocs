// Teste do lote 4: aba Histórico (site completo dentro do VibDocs, sem recarregar ao trocar de tela) e tela de Ajuda.
// Uso: node scripts/v2-lote4-teste.mjs [url]
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:5173/?demo'
const nav = await chromium.launch({ channel: 'msedge' })
const pg = await nav.newPage({ viewport: { width: 1440, height: 900 } })
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
let cargas = 0
pg.on('framenavigated', (f) => f !== pg.mainFrame() && f.url().includes('historico-preditivo') && cargas++)
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}

await pg.goto(url)
await pg.waitForTimeout(1500)
const hist = pg.getByRole('button', { name: 'Histórico preditivo' })
await hist.click()
const quadro = pg.frameLocator('iframe[title="Histórico Preditivo"]')
confere(await quadro.getByText('HISTÓRICO', { exact: false }).first().waitFor({ timeout: 20000 }).then(() => true, () => false), 'site do Histórico aparece dentro do VibDocs')
await pg.getByRole('tab', { name: 'Busca por equipamento' }).click()
await pg.waitForTimeout(500)
await pg.getByRole('tab', { name: 'Site completo' }).click()
await pg.getByRole('button', { name: /^Início/ }).first().click()
await pg.waitForTimeout(500)
await hist.click()
await pg.waitForTimeout(1500)
confere(cargas === 1, `site carregado uma vez só ao trocar de aba e de tela (${cargas})`)

await pg.getByRole('button', { name: 'Ajuda' }).click()
confere(await pg.getByRole('heading', { name: 'Como usar o VibDocs' }).waitFor({ timeout: 8000 }).then(() => true, () => false), 'tela de Ajuda abre pela barra lateral')
await pg.getByRole('link', { name: /Bancos de vibração/ }).click()
await pg.waitForTimeout(300)
confere(await pg.evaluate(() => document.activeElement?.id === 'ajuda-bancos'), 'índice da Ajuda leva o foco à seção')
confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
