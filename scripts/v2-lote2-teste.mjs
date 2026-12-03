// Teste do botão "Atualizar dados" (links dos fluxos do Power Automate) na demonstração (usuário administrador).
// Uso: node scripts/v2-lote2-teste.mjs [url]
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

await pg.goto(url)
await pg.waitForTimeout(1500)
const irInicio = pg.getByRole('button', { name: /^Início/ }).first()
if (await irInicio.count()) await irInicio.click()
const botao = pg.getByRole('button', { name: 'Atualizar dados' })
confere(await botao.waitFor({ timeout: 8000 }).then(() => true, () => false), 'botão Atualizar dados no início (admin)')
await botao.click()
confere(await pg.getByText(/Cadastros › Fluxos/).first().isVisible().catch(() => false), 'sem fluxos: explica onde cadastrar')

// cadastra um fluxo
await pg.keyboard.press('Escape')
await pg.getByRole('button', { name: /Cadastros/ }).first().click()
await pg.getByRole('tab', { name: 'Fluxos' }).click()
await pg.getByRole('button', { name: 'Adicionar fluxo' }).click()
await pg.getByLabel('Nome do fluxo 1').fill('Copiar bancos (teste)')
await pg.getByLabel('Endereço do fluxo 1').fill('https://make.powerautomate.com/environments/x/flows/y/details')
await pg.getByRole('button', { name: 'Salvar fluxos' }).click()
await pg.waitForTimeout(500)

if (await irInicio.count()) await irInicio.click()
await pg.getByRole('button', { name: 'Atualizar dados' }).click()
const link = pg.getByRole('link', { name: /Copiar bancos \(teste\)/ })
confere((await link.getAttribute('target').catch(() => null)) === '_blank', 'fluxo cadastrado aparece como link em nova aba')
confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
