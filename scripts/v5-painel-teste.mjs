// Teste da v5: painel do mês em PDF (botão na página da unidade e ao emitir um relatório).
// Uso: node scripts/v5-painel-teste.mjs [url] [arquivo-saida.pdf]
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5173/'
const saida = process.argv[3]
const nav = await chromium.launch({ channel: 'msedge' })
const ctx = await nav.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true })
const pg = await ctx.newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
pg.on('dialog', (d) => d.accept())
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const lerPainel = () =>
  pg.evaluate(async () => {
    try {
      let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
      for (const n of ['VibDocs', 'paineis', 'Barreiro']) d = await d.getDirectoryHandle(n)
      const l = []
      for await (const [n, h] of d.entries()) l.push({ n, t: await (await h.getFile()).slice(0, 5).text(), m: (await h.getFile()).lastModified })
      return l
    } catch {
      return []
    }
  })

await pg.goto(`${base}?demo`)
await pg.getByText(/(Bom dia|Boa tarde|Boa noite), Ana\./).waitFor({ timeout: 90000 })
await pg.locator('.cartao-usina', { hasText: 'Barreiro' }).click()
await pg.locator('.painel-usina table').waitFor({ timeout: 20000 })

// 1. botão: gera, grava na pasta e baixa
const [dl] = await Promise.all([pg.waitForEvent('download'), pg.getByRole('button', { name: 'PDF do painel' }).click()])
await pg.locator('[data-estado-pdf]', { hasText: 'salvo em' }).waitFor({ timeout: 15000 })
const arq = await lerPainel()
confere(arq.length === 1 && /^\d{4}-\d{2}\.pdf$/.test(arq[0].n) && arq[0].t === '%PDF-', `gravado em VibDocs/paineis/Barreiro/ (${JSON.stringify(arq.map((a) => a.n))})`)
const caminho = await dl.path()
const { readFileSync } = await import('node:fs')
const bytes = readFileSync(caminho)
confere(bytes.subarray(0, 5).toString() === '%PDF-' && /\/Count 1\b/.test(bytes.toString('latin1')), `download é um PDF de uma página (${bytes.length} bytes)`)
if (saida) writeFileSync(saida, bytes)

// 2. emitir um relatório refaz o painel do mês
const antes = arq[0].m
await pg.waitForTimeout(1100)
await pg.locator('.painel-usina tr', { hasText: 'LAM' }).locator('button').first().click()
await pg.getByRole('button', { name: /Andamento do relatório|Em revisão/ }).first().click()
await pg.getByRole('option', { name: 'Emitido' }).click()
let depois = antes
for (let i = 0; i < 20 && depois === antes; i++) {
  await pg.waitForTimeout(500)
  depois = (await lerPainel())[0]?.m ?? antes
}
confere(depois > antes, 'emitir o relatório LAM atualiza o PDF do painel')

confere(!erros.length, `sem erros na página ${erros.join(' | ')}`)
await nav.close()
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok')
process.exitCode = falhas ? 1 : 0
