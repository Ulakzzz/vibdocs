// Teste de ponta a ponta do lote 1 da v2 na demonstração. Uso: node scripts/v2-lote1-teste.mjs [url] [pasta-quadros]
import { chromium } from 'playwright-core'

const url = process.argv[2] ?? 'http://localhost:5173/?demo=simples'
const pasta = process.argv[3]
const nav = await chromium.launch({ channel: 'msedge' })
const pg = await (await nav.newContext({ acceptDownloads: true, viewport: { width: 1500, height: 1000 } })).newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const foto = async (nome) => pasta && pg.screenshot({ path: `${pasta}/${nome}.png` })

await pg.goto(url)
await pg.waitForSelector('.so-impressao .pagina', { state: 'attached', timeout: 20000 })
await pg.getByRole('tab', { name: /^Anomalias/ }).click()

// --- GUT (tarefas 2 e 3) ---
const marcarGut = async () => {
  await pg.getByRole('tab', { name: /^Anomalias/ }).click()
  await pg.locator('section.gut').first().waitFor()
  const calc = pg.getByRole('button', { name: 'Calcular GUT' })
  if (await calc.count()) await calc.first().click()
  await pg.getByRole('button', { name: /Modo de falha/ }).first().click()
  await pg.locator('li[role=option]', { hasText: 'Desalinhamento' }).first().click()
  for (const [grupo, n] of [['G', '3'], ['U', '4'], ['T', '5']])
    await pg.getByRole('radiogroup', { name: grupo, exact: true }).getByRole('radio', { name: n, exact: true }).click()
  await pg.waitForTimeout(600)
}
await marcarGut()
const linhas = (await pg.locator('.so-impressao .anom-gut').allInnerTexts()).map((t) => t.replace(/ /g, ' '))
const comQuebra = await pg.locator('.so-impressao .anom-gut').evaluateAll((l) => l.some((e) => !!e.querySelector('br')))
confere(comQuebra && linhas.includes('GUT (Desalinhamento)(G:3) x (U:4) x (T:5) = 60'), `linha do GUT na prévia: ${JSON.stringify(linhas)}`)
await foto('v2-gut')
// a mesma linha no Word exportado
const textoDoWord = async () => {
  const espera = pg.waitForEvent('download', { timeout: 60000 })
  await pg.getByRole('button', { name: 'Exportar Word' }).click()
  const semModelo = pg.getByRole('button', { name: 'Exportar no layout padrão' })
  if (await semModelo.waitFor({ timeout: 2500 }).then(() => true, () => false)) await semModelo.click()
  const dl = await espera
  const JSZip = (await import('jszip')).default
  const zip = await JSZip.loadAsync(await (await import('node:fs/promises')).readFile(await dl.path()))
  return (await zip.file('word/document.xml').async('string')).replace(/<[^>]+>/g, '')
}
const docx = await textoDoWord()
confere(docx.replace(/ /g, ' ').includes('GUT (Desalinhamento)') && docx.replace(/ /g, ' ').includes('(G:3) x (U:4) x (T:5) = 60'), 'linha do GUT no Word')

if (process.argv.includes('--ordem')) {
  // tarefa 3: GUT depois de "Observações adicionais"; balão ao passar o mouse
  const ordem = await pg.evaluate(() => {
    const obs = [...document.querySelectorAll('label, span, p')].find((x) => /Observações adicionais/.test(x.textContent ?? ''))
    const gut = document.querySelector('section.gut')
    return obs && gut ? !!(obs.compareDocumentPosition(gut) & Node.DOCUMENT_POSITION_FOLLOWING) : null
  })
  confere(ordem === true, 'GUT vem depois de Observações adicionais')
  await pg.getByRole('radiogroup', { name: 'G', exact: true }).getByRole('radio', { name: '2', exact: true }).hover()
  await pg.waitForTimeout(300)
  confere(await pg.locator('.gut-balao:visible').count() > 0, 'balão com o critério ao passar o mouse')
}

// --- nota do equipamento (tarefa 4) ---
const NOTA = 'A base costuma trincar (nota de teste).'
await pg.getByRole('button', { name: '+ Adicionar nota do equipamento' }).first().click()
await pg.locator('.nota-equip textarea').fill(NOTA)
await pg.getByRole('button', { name: 'Salvar nota' }).click()
await pg.locator('[data-nota-equip]').first().waitFor()
await pg.reload()
await pg.waitForSelector('.so-impressao .pagina', { state: 'attached', timeout: 20000 })
await pg.getByRole('tab', { name: /^Anomalias/ }).click()
await pg.locator('[data-nota-equip]').first().waitFor({ timeout: 10000 }).catch(() => {})
confere((await pg.locator('[data-nota-equip]').first().innerText().catch(() => '')).includes(NOTA), 'nota continua depois de recarregar')
confere(!(await pg.locator('.so-impressao').innerText()).includes(NOTA), 'nota não sai no relatório')

// --- herdar do mês anterior (tarefa 5): na demonstração não há mês anterior → aviso claro ---
await pg.getByRole('tab', { name: /^Relatório/ }).click()
const herda = pg.getByText(/Não há rascunho de .* para esta área|Herdar do mês anterior/).first()
confere(await herda.waitFor({ timeout: 8000 }).then(() => true, () => false), 'opção de herdar do mês anterior na aba Relatório')

// --- seções do relatório (tarefa 6) ---
const titulos = async () => (await pg.locator('.so-impressao h2.tit-num').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim())
const antes = await titulos()
confere(antes.some((t) => /Índice de execução/.test(t)), `títulos antes: ${antes.join(' | ')}`)
await pg.getByRole('checkbox', { name: 'Indicadores de execução' }).uncheck()
await pg.getByRole('checkbox', { name: 'Gráficos de tendência' }).uncheck()
await pg.waitForTimeout(600)
const depois = await titulos()
confere(!depois.some((t) => /Índice de execução/.test(t)), 'sem Índice de execução depois de desligar')
confere(depois.some((t) => /^2\. ?Indicadores de anomalia/.test(t)), `numeração ajustada: ${depois.join(' | ')}`)
await marcarGut()
confere((await pg.locator('.so-impressao .anom-gut').count()) > 0, 'linha do GUT presente antes de desligar')
await pg.getByRole('tab', { name: /^Relatório/ }).click()
await pg.getByRole('checkbox', { name: 'Linha do GUT' }).uncheck()
await pg.waitForTimeout(400)
confere((await pg.locator('.so-impressao .anom-gut').count()) === 0, 'linha do GUT some ao desligar')
const docx2 = await textoDoWord()
confere(!docx2.includes('Índice de execução') && !docx2.replace(/ /g, ' ').includes('GUT (Desalinhamento)'), 'Word respeita as seções desligadas')

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
