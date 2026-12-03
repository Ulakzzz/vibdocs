// Teste da v5: comentários do revisor no relatório em revisão (demonstração completa).
// Uso: node scripts/v5-comentarios-teste.mjs [url]   (servidor: npm run dev -- --port 5173)
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5173/'
const nav = await chromium.launch({ channel: 'msedge' })
const ctx = await nav.newContext({ viewport: { width: 1440, height: 950 } })
const pg = await ctx.newPage()
const erros = []
const dialogos = []
pg.on('pageerror', (e) => erros.push(e.message))
let aceitar = true
pg.on('dialog', (d) => {
  dialogos.push(d.message())
  void (aceitar ? d.accept() : d.dismiss())
})
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const arquivos = () =>
  pg.evaluate(async () => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
    for (const n of ['VibDocs', 'rascunhos', 'Barreiro']) d = await d.getDirectoryHandle(n)
    for (let k = 0; k < 2; k++) {
      const l = []
      for await (const n of d.keys()) l.push(n)
      d = await d.getDirectoryHandle(l.sort().at(-1))
    }
    d = await (await d.getDirectoryHandle('LAM')).getDirectoryHandle('comentarios')
    const l = []
    for await (const n of d.keys()) l.push(n)
    return l.sort()
  })
const conta = async (id) => {
  await pg.locator('.faixa-demo select').selectOption(id)
  await pg.waitForTimeout(1200)
}
const abrirLam = async () => {
  await pg.locator('aside button[title="Início"]').click()
  await pg.locator('.cartao-usina', { hasText: 'Barreiro' }).click()
  await pg.locator('.painel-usina tr', { hasText: 'LAM' }).locator('button').first().click()
  await pg.locator('.balao-comentarios').waitFor({ timeout: 20000 })
}

await pg.goto(`${base}?demo`)
await pg.getByText(/(Bom dia|Boa tarde|Boa noite), Ana\./).waitFor({ timeout: 90000 })

// 1. revisora abre o relatório em revisão: um comentário aberto (o outro já resolvido)
await conta('demo-carla')
await abrirLam()
await pg.locator('.balao-comentarios.com').waitFor({ timeout: 20000 })
confere((await pg.locator('.balao-comentarios').innerText()).includes('1'), 'balão com 1 comentário aberto')
confere((await pg.locator('.balao-aba').innerText()) === '1', 'contador na aba Anomalias')
await pg.locator('.balao-comentarios').click()
confere((await pg.locator('.fio-comentario').count()) === 1, 'gaveta mostra só os abertos')
await pg.getByLabel('mostrar resolvidos').check()
confere((await pg.locator('.fio-comentario.resolvido').count()) === 1, 'resolvido aparece ao marcar "mostrar resolvidos"')

// 2. novo comentário no relatório inteiro
await pg.getByLabel('Comentar sobre').selectOption('relatorio')
await pg.getByLabel('Novo comentário').fill('Revisar o texto da conclusão.')
await pg.getByRole('button', { name: 'Comentar' }).click()
await pg.locator('.fio-comentario', { hasText: 'Revisar o texto da conclusão.' }).waitFor({ timeout: 10000 })
const lista = await arquivos()
confere(lista.filter((n) => /^[a-z0-9]+\.json$/.test(n)).length === 3, `um arquivo por comentário (${lista.join(', ')})`)
await pg.locator('.balao-comentarios', { hasText: '2' }).waitFor({ timeout: 10000 })
confere(true, 'balão passa a 2 abertos')

// 3. técnico responde e resolve (não abre comentário novo)
await conta('demo-bruno')
await abrirLam()
await pg.locator('.balao-comentarios').click()
confere(!(await pg.getByLabel('Novo comentário').count()), 'técnico não abre comentário novo')
const fio = pg.locator('.fio-comentario', { hasText: 'Revisar o texto da conclusão.' })
await fio.getByLabel('Resposta').fill('Feito.')
await fio.getByRole('button', { name: 'Responder' }).click()
await fio.locator('.resposta-comentario', { hasText: 'Feito.' }).waitFor({ timeout: 10000 })
await fio.getByRole('button', { name: 'Resolvido' }).click()
await pg.locator('.balao-comentarios', { hasText: '1' }).waitFor({ timeout: 10000 })
confere((await arquivos()).some((n) => n.endsWith('-ok.json')), 'resolver grava {id}-ok.json')

// 4. emitir com comentário aberto pede confirmação; recusar mantém o andamento
await pg.locator('[aria-label="Fechar comentários"]').click()
aceitar = false
await pg.getByRole('button', { name: /Andamento do relatório|Em revisão/ }).first().click()
await pg.getByRole('option', { name: 'Emitido' }).click()
await pg.waitForTimeout(500)
confere(dialogos.some((m) => /Há 1 comentário aberto do revisor\. Emitir assim mesmo\?/.test(m)), `confirmação antes de emitir (${dialogos.at(-1)})`)
confere(/Em revisão/.test(await pg.getByRole('button', { name: /Andamento do relatório|Em revisão/ }).first().innerText()), 'recusar mantém "Em revisão"')
aceitar = true

// 5. cliente não vê a conversa interna
await conta('demo-diego')
await pg.locator('.portal-cliente').waitFor({ timeout: 20000 })
await pg.locator('.relatorios-emitidos li button').first().click()
await pg.getByRole('button', { name: /Emitido/ }).first().waitFor({ timeout: 20000 })
confere(!(await pg.locator('.balao-comentarios').count()), 'cliente não vê comentários')

confere(!erros.length, `sem erros na página ${erros.join(' | ')}`)
await nav.close()
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok')
process.exitCode = falhas ? 1 : 0
