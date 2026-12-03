// Teste do lote 3 da v3: linha do tempo do equipamento (um ponto por mês, clicar abre aquele mês).
// Pasta falsa no OPFS do navegador (mesma estrutura da pasta do SharePoint) e uma conta de teste criada pelo próprio site.
// Uso: node scripts/v3-linha-teste.mjs [url]   (servidor: npx vite --port 5173)
import { chromium } from 'playwright-core'
import * as XLSX from 'xlsx'

const url = process.argv[2] ?? 'http://localhost:5173/'
const nav = await chromium.launch({ channel: 'msedge' })
const ctx = await nav.newContext({ viewport: { width: 1400, height: 950 } })
await ctx.addInitScript(() => {
  // a pasta "escolhida" é uma pasta do OPFS; permissões sempre concedidas
  const raiz = async () => {
    const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('raiz', { create: true })
    await d.getDirectoryHandle('Planilhas de Controle Gerencial', { create: true })
    return d
  }
  window.showDirectoryPicker = raiz
  window.__raizTeste = raiz
  const P = FileSystemDirectoryHandle.prototype
  P.queryPermission = async () => 'granted'
  P.requestPermission = async () => 'granted'
})
const pg = await ctx.newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const SENHA = 'teste-linha-123'


// planilha de controle de Barreiro (mesma nos 4 meses) e rascunhos de AAA em cada mês
const hoje = new Date()
const NOMES_MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const meses = [3, 2, 1, 0].map((k) => {
  const d = new Date(hoje.getFullYear(), hoje.getMonth() - k, 1)
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return { ano: String(d.getFullYear()), mm, pasta: `${mm}-${NOMES_MES[d.getMonth()]}`, ref: `${d.getFullYear()}-${mm}`, nome: `${NOMES_MES[d.getMonth()]} ${d.getFullYear()}` }
})
const linhas = [['7501-AAA-001', '1'], ['7501-AAA-002', '1'], ['7501-AAA-003', '1']]
const ws = XLSX.utils.aoa_to_sheet([
  ['Plano', 'Ordem', 'Descrição', 'Execução', 'Local de instalação', 'Área', 'Condição'],
  ...linhas.map(([t, c], i) => ['1100', String(900000 + i), `VIB ${t}`, 'X', t, 'x', c]),
])
const wb = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(wb, ws, 'Vibração')
const xlsxB64 = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })).toString('base64')
await pg.goto(url)
// condição de 7501-AAA-002 mês a mês: 1, 3 (GUT Rolamento 3x4x5), 4, 4
const conds = ['1', '3', '4', '4']
const eu = await pg.evaluate(async ([senha, xlsxB64, meses, linhas, conds]) => {
  const opfs = await navigator.storage.getDirectory()
  await opfs.removeEntry('raiz', { recursive: true }).catch(() => {})
  const raiz = await window.__raizTeste()
  const { criarConta, repoPasta } = await import('/src/lib/usuarios.ts')
  const { novoRelatorio } = await import('/src/lib/relatorio.ts')
  const bytes = Uint8Array.from(atob(xlsxB64), (c) => c.charCodeAt(0))
  for (const [i, m] of meses.entries()) {
    let d = raiz
    for (const p of ['Planilhas de Controle Gerencial', 'Barreiro', m.ano, m.pasta]) d = await d.getDirectoryHandle(p, { create: true })
    const w = await (await d.getFileHandle('Planilha de Controle Barreiro.xlsx', { create: true })).createWritable()
    await w.write(bytes)
    await w.close()
    const ls = linhas.map(([t, c], j) => ({ local: t, condicao: c, ordem: String(j), descricao: t, executado: true, area: '' }))
    const r = novoRelatorio({ usina: 'Barreiro', sigla: 'AAA', mesReferencia: m.ref, sequencia: i + 1, analista: 'Teste', linhas: ls })
    r.status = i < 3 ? 'emitido' : 'rascunho'
    r.equipamentos = r.equipamentos.map((e) => (e.local === '7501-AAA-002' ? { ...e, condicao: conds[i] } : e))
    if (conds[i] === '3') r.anomalias['7501-AAA-002'] = { ...(r.anomalias['7501-AAA-002'] ?? { equipamento: '', dataMedicao: '', reincidenteDesde: '', notasPR: '', eixos: [], imagens: [] }), gut: { modo: 'Rolamento', g: 3, u: 4, t: 5, criticidade: 'A' } }
    let x = raiz
    for (const p of ['VibDocs', 'rascunhos', 'Barreiro', m.ano, m.mm, 'AAA']) x = await x.getDirectoryHandle(p, { create: true })
    const f = await (await x.getFileHandle('relatorio.json', { create: true })).createWritable()
    await f.write(JSON.stringify(r))
    await f.close()
  }
  const u = await criarConta(repoPasta(raiz), { nome: 'Teste Linha', email: '', cargo: '', senha })
  return u.id
}, [SENHA, xlsxB64, meses, linhas, conds])
await pg.reload()
await pg.getByRole('button', { name: /Escolher pasta/ }).click()
await pg.waitForTimeout(1500)
await pg.locator('select').first().selectOption(eu)
await pg.locator('input[type=password]').fill(SENHA)
await pg.getByRole('button', { name: /^Entrar/ }).click()
await pg.waitForTimeout(3000)

await pg.locator('.cartao-usina', { hasText: 'Barreiro' }).click()
await pg.locator('.painel-usina').waitFor({ timeout: 20000 })
await pg.locator('.painel-usina').getByRole('button', { name: /AAA/ }).first().click()
await pg.waitForTimeout(2500)
await pg.getByRole('tab', { name: /Equipamentos/ }).first().click().catch(() => {})
const botao = pg.getByRole('button', { name: 'Linha do tempo de 7501-AAA-002' }).first()
confere(await botao.waitFor({ timeout: 10000 }).then(() => true, () => false), 'TAG na aba Equipamentos abre a linha do tempo')
await botao.click()
const painel = pg.locator('.linha-tempo')
await painel.waitFor({ timeout: 10000 })
await pg.waitForFunction(() => document.querySelectorAll('.linha-tempo [data-mes]').length >= 4, null, { timeout: 15000 }).catch(() => {})
const pts = await painel.locator('[data-mes]').evaluateAll((l) => l.map((e) => [e.getAttribute('data-mes'), e.getAttribute('data-condicao')]))
confere(JSON.stringify(pts) === JSON.stringify(meses.map((m, i) => [m.ref, conds[i]])), `um ponto por mês, do mais antigo: ${JSON.stringify(pts)}`)
const txt = (await painel.innerText()).replace(/\s+/g, ' ')
confere(/GUT 60/.test(txt) && /Rolamento/.test(txt), `GUT e modo de falha no mês com anomalia: ${txt.slice(0, 200)}`)
confere(/este relatório/i.test(txt), 'mês do relatório aberto marcado "este relatório"')
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-linha.png` })
await painel.getByRole('button', { name: new RegExp(`Abrir .*${meses[0].nome}`, 'i') }).click()
await pg.waitForTimeout(3500)
confere((await pg.locator('.linha-tempo').count()) === 0, 'clicar no mês fecha o painel')
const corpo = await pg.locator('body').innerText()
confere(corpo.includes(meses[0].nome), `abre o relatório de ${meses[0].nome}`)
const chip = await pg.locator('[data-local-eq="7501-AAA-002"]').innerText().catch(() => '')
confere(/\b1\b/.test(chip) && !/\b4\b\s+Alarme/.test(chip), `condição de ${meses[0].nome} (1) na linha do equipamento: ${chip.replace(/\s+/g, ' ').slice(0, 80)}`)

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
