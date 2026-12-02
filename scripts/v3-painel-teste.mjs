// Teste do lote 2 da v3: página da usina (tabela de áreas, totais, gráficos) antes do relatório.
// Pasta falsa no OPFS do navegador (mesma estrutura da pasta do SharePoint) e uma conta de teste criada pelo próprio site.
// Uso: node scripts/v3-painel-teste.mjs [url]   (servidor: npx vite --port 5173)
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
const SENHA = 'teste-painel-123'


// planilha de controle de Barreiro do mês atual: 3 áreas (AAA, BBB, CCC)
const hoje = new Date()
const ano = String(hoje.getFullYear())
const mm = String(hoje.getMonth() + 1).padStart(2, '0')
const NOMES_MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const mesPasta = `${mm}-${NOMES_MES[hoje.getMonth()]}`
const mesRef = `${ano}-${mm}`
const anterior = hoje.getMonth() === 0 ? `${+ano - 1}-12` : `${ano}-${String(hoje.getMonth()).padStart(2, '0')}`
const linhas = [
  ['7501-AAA-001', '1'], ['7501-AAA-002', '4'], ['7501-AAA-003', '3'],
  ['7501-BBB-001', '1'], ['7501-BBB-002', '2'],
  ['7501-CCC-001', '1'], ['7501-CCC-002', '1'],
]
const ws = XLSX.utils.aoa_to_sheet([
  ['Plano', 'Ordem', 'Descrição', 'Execução', 'Local de instalação', 'Área', 'Condição'],
  ...linhas.map(([t, c], i) => ['1100', String(900000 + i), `VIB ${t}`, 'X', t, 'x', c]),
])
const wb = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(wb, ws, 'Vibração')
const xlsxB64 = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })).toString('base64')
await pg.goto(url)
// pasta limpa + conta de teste (primeira conta = administrador ativo)
const eu = await pg.evaluate(async ([senha, xlsxB64, ano, mesPasta, mesRef, anterior, linhas]) => {
  const opfs = await navigator.storage.getDirectory()
  await opfs.removeEntry('raiz', { recursive: true }).catch(() => {})
  const raiz = await window.__raizTeste()
  const { criarConta, repoPasta } = await import('/src/lib/usuarios.ts')
  // planilha
  let d = raiz
  for (const p of ['Planilhas de Controle Gerencial', 'Barreiro', ano, mesPasta]) d = await d.getDirectoryHandle(p, { create: true })
  const bytes = Uint8Array.from(atob(xlsxB64), (c) => c.charCodeAt(0))
  let w = await (await d.getFileHandle('Planilha de Controle Barreiro.xlsx', { create: true })).createWritable()
  await w.write(bytes)
  await w.close()
  // rascunhos: AAA emitido (mês atual e anterior), BBB rascunho; CCC sem rascunho
  const { novoRelatorio } = await import('/src/lib/relatorio.ts')
  const gravarRel = async (sigla, mref, status, conds) => {
    const ls = linhas.filter(([t]) => t.includes(`-${sigla}-`)).map(([t, c], i) => ({ local: t, condicao: c, ordem: String(i), descricao: t, executado: true, area: '' }))
    const r = novoRelatorio({ usina: 'Barreiro', sigla, mesReferencia: mref, sequencia: 1, analista: 'Teste', linhas: ls })
    r.status = status
    r.equipamentos = r.equipamentos.map((e, i) => ({ ...e, condicao: conds[i] ?? e.condicao }))
    let x = raiz
    for (const p of ['VibDocs', 'rascunhos', 'Barreiro', mref.slice(0, 4), mref.slice(5), sigla]) x = await x.getDirectoryHandle(p, { create: true })
    const f = await (await x.getFileHandle('relatorio.json', { create: true })).createWritable()
    await f.write(JSON.stringify(r))
    await f.close()
  }
  await gravarRel('AAA', mesRef, 'emitido', ['1', '4', '3'])
  await gravarRel('BBB', mesRef, 'rascunho', ['1', '1'])
  await gravarRel('AAA', anterior, 'emitido', ['4', '4', '3'])
  {
    let x = raiz
    for (const p of ['VibDocs', 'rascunhos', 'Barreiro', anterior.slice(0, 4), anterior.slice(5), 'BBB']) x = await x.getDirectoryHandle(p, { create: true })
    const f = await (await x.getFileHandle('relatorio.json', { create: true })).createWritable()
    await f.write('{}')
    await f.close()
  }
  const u = await criarConta(repoPasta(raiz), { nome: 'Teste Painel', email: '', cargo: '', senha })
  return u.id
}, [SENHA, xlsxB64, ano, mesPasta, mesRef, anterior, linhas])
await pg.reload()
await pg.getByRole('button', { name: /Escolher pasta/ }).click()
await pg.waitForTimeout(1500)
await pg.locator('select').first().selectOption(eu)
await pg.locator('input[type=password]').fill(SENHA)
await pg.getByRole('button', { name: /^Entrar/ }).click()
await pg.waitForTimeout(3000)

const pc = await pg.evaluate(() => localStorage.getItem('vibdocs.pc'))
const chave = `${eu}-${pc}`
const existe = (partes) =>
  pg.evaluate(async (partes) => {
    try {
      let d = await window.__raizTeste()
      for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p)
      await d.getFileHandle(partes.at(-1))
      return true
    } catch {
      return false
    }
  }, partes)

await pg.locator('.cartao-usina', { hasText: 'Barreiro' }).click()
const painel = pg.locator('.painel-usina')
await painel.waitFor({ timeout: 20000 })
await pg.waitForFunction(() => document.querySelectorAll('.painel-usina tbody tr').length === 3, null, { timeout: 20000 }).catch(() => {})
const linhasTab = (await painel.locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' '))
confere(linhasTab.length === 3, `3 áreas na tabela: ${JSON.stringify(linhasTab)}`)
confere(/AAA.*Emitido/.test(linhasTab[0] ?? '') && /BBB.*Rascunho/.test(linhasTab[1] ?? '') && /CCC.*Falta/.test(linhasTab[2] ?? ''), 'status por área: Emitido, Rascunho, Falta')
confere(/AAA.*\b2\b.*\b1\b/.test(linhasTab[0] ?? ''), `AAA com 2 anomalias e 1 em alarme: ${linhasTab[0]}`)
const tot = (await painel.locator('.painel-totais').innerText()).replace(/\s+/g, ' ')
confere(/1 de 3/.test(tot), `totais mostram "1 de 3" faltando: ${tot}`)
const barras = await painel.locator('.grafico-meses [data-valor]').evaluateAll((l) => l.map((b) => +b.getAttribute('data-valor')))
confere(barras.length === 6 && barras[5] === 2 && barras[4] === 3 && barras.slice(0, 4).every((v) => v === 0), `anomalias por mês (6 barras): ${JSON.stringify(barras)}`)
const leg = (await painel.locator('.grafico-condicao').innerText()).replace(/\s+/g, ' ')
confere(/Alarme 1/.test(leg) && /Alerta 1/.test(leg) && /Pré-alerta 0/.test(leg), `condição do mês: ${leg}`)
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-painel.png`, fullPage: true })
confere(!(await existe(['VibDocs', 'rascunhos', 'Barreiro', ano, mm, 'CCC', 'relatorio.json'])), 'abrir a usina não cria rascunho para área sem relatório')

await painel.getByRole('button', { name: /BBB/ }).first().click()
await pg.waitForTimeout(2500)
confere((await pg.locator('.painel-usina').count()) === 0, 'clicar na área abre o relatório')
const area = await pg.getByRole('button', { name: /Área/ }).first().innerText().catch(() => '')
confere(/BBB/.test(area), `relatório da área BBB aberto: ${area}`)
await pg.getByRole('button', { name: 'Visão da usina' }).click()
await painel.waitFor({ timeout: 10000 })
confere((await painel.count()) === 1, '"Visão da usina" volta para a página da usina')

// paleta (Ctrl+K) > Áreas: sai da página da usina e abre a área
await pg.keyboard.press('Control+k')
await pg.getByPlaceholder(/Buscar usina, área/).fill('CCC')
await pg.waitForTimeout(400)
await pg.keyboard.press('Enter')
await pg.waitForTimeout(2500)
confere((await pg.locator('.painel-usina').count()) === 0, 'área escolhida na paleta abre o relatório')

// usina sem planilha: não pode mostrar as áreas da usina anterior
await pg.locator('button[title="Início"]').click()
await pg.locator('.cartao-usina', { hasText: 'Jeceaba' }).click()
await painel.waitFor({ timeout: 10000 })
await pg.waitForTimeout(2500)
const txtJ = (await painel.innerText()).replace(/\s+/g, ' ')
confere(!/AAA|BBB|CCC/.test(txtJ) && /Nenhuma área/.test(txtJ), `usina sem planilha não mostra áreas de outra usina: ${txtJ.slice(0, 120)}`)
confere(!(await pg.evaluate(async () => { try { await (await (await window.__raizTeste()).getDirectoryHandle('VibDocs')).getDirectoryHandle('rascunhos').then((d) => d.getDirectoryHandle('Jeceaba')); return true } catch { return false } })), 'nenhum rascunho criado em Jeceaba')

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
