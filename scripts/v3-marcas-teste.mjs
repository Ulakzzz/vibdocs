// Teste do lote 4 da v3: marcações na foto (colar, marcar, desfazer, remover; original intacto; Word com as marcas).
// Pasta falsa no OPFS do navegador (mesma estrutura da pasta do SharePoint) e uma conta de teste criada pelo próprio site.
// Uso: node scripts/v3-marcas-teste.mjs [url]   (servidor: npx vite --port 5173)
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
const SENHA = 'teste-marcas-123'


const hoje = new Date()
const NOMES_MES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const mm = String(hoje.getMonth() + 1).padStart(2, '0')
const m = { ano: String(hoje.getFullYear()), mm, pasta: `${mm}-${NOMES_MES[hoje.getMonth()]}`, ref: `${hoje.getFullYear()}-${mm}` }
const linhas = [['7501-AAA-001', '1'], ['7501-AAA-002', '3']]
const ws = XLSX.utils.aoa_to_sheet([
  ['Plano', 'Ordem', 'Descrição', 'Execução', 'Local de instalação', 'Área', 'Condição'],
  ...linhas.map(([t, c], i) => ['1100', String(900000 + i), `VIB ${t}`, 'X', t, 'x', c]),
])
const wb = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(wb, ws, 'Vibração')
const xlsxB64 = Buffer.from(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' })).toString('base64')
await pg.goto(url)
const eu = await pg.evaluate(async ([senha, xlsxB64, m, linhas]) => {
  const opfs = await navigator.storage.getDirectory()
  await opfs.removeEntry('raiz', { recursive: true }).catch(() => {})
  const raiz = await window.__raizTeste()
  const { criarConta, repoPasta } = await import('/src/lib/usuarios.ts')
  const { novoRelatorio } = await import('/src/lib/relatorio.ts')
  let d = raiz
  for (const p of ['Planilhas de Controle Gerencial', 'Barreiro', m.ano, m.pasta]) d = await d.getDirectoryHandle(p, { create: true })
  const w = await (await d.getFileHandle('Planilha de Controle Barreiro.xlsx', { create: true })).createWritable()
  await w.write(Uint8Array.from(atob(xlsxB64), (c) => c.charCodeAt(0)))
  await w.close()
  const ls = linhas.map(([t, c], j) => ({ local: t, condicao: c, ordem: String(j), descricao: t, executado: true, area: '' }))
  const r = novoRelatorio({ usina: 'Barreiro', sigla: 'AAA', mesReferencia: m.ref, sequencia: 1, analista: 'Teste', linhas: ls })
  let x = raiz
  for (const p of ['VibDocs', 'rascunhos', 'Barreiro', m.ano, m.mm, 'AAA']) x = await x.getDirectoryHandle(p, { create: true })
  const f = await (await x.getFileHandle('relatorio.json', { create: true })).createWritable()
  await f.write(JSON.stringify(r))
  await f.close()
  const u = await criarConta(repoPasta(raiz), { nome: 'Teste Marcas', email: '', cargo: '', senha })
  return u.id
}, [SENHA, xlsxB64, m, linhas])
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
await pg.locator('button.trilho-item[title="Anomalias"]').click()
await pg.waitForTimeout(1500)

// colar uma imagem (Ctrl+V) em qualquer lugar da anomalia: aqui no corpo da página, sem focar a área de imagens
await pg.evaluate(async () => {
  const c = document.createElement('canvas')
  c.width = 200
  c.height = 100
  const g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, 200, 100)
  g.fillStyle = '#888'
  g.fillRect(60, 30, 80, 40)
  const b = await new Promise((ok) => c.toBlob(ok, 'image/png'))
  const dt = new DataTransfer()
  dt.items.add(new File([b], 'print.png', { type: 'image/png' }))
  document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }))
})
const linhaImg = pg.locator('li[data-img-id]').first()
confere(await linhaImg.waitFor({ timeout: 8000 }).then(() => true, () => false), 'Ctrl+V com imagem em qualquer lugar da anomalia adiciona a imagem')
const idImg = await linhaImg.getAttribute('data-img-id').catch(() => '')
const tamanho = () => pg.evaluate(async (id) => (await (await import('/src/lib/imagens.ts')).blobImagem(id))?.size ?? -1, idImg)
const antes = await tamanho()

const desenhar = async (x1, y1, x2, y2) => {
  const b = await pg.locator('.marcas-tela').boundingBox()
  await pg.mouse.move(b.x + b.width * x1, b.y + b.height * y1)
  await pg.mouse.down()
  await pg.mouse.move(b.x + b.width * ((x1 + x2) / 2), b.y + b.height * ((y1 + y2) / 2), { steps: 4 })
  await pg.mouse.move(b.x + b.width * x2, b.y + b.height * y2, { steps: 4 })
  await pg.mouse.up()
}
const editor = pg.locator('.editor-marcas')
const nMarcas = () => editor.locator('.marcas-tela [data-marca]').count()
await linhaImg.getByRole('button', { name: /^Marcar/ }).click()
confere(await editor.waitFor({ timeout: 5000 }).then(() => true, () => false), '"Marcar" abre o editor')
await editor.getByRole('button', { name: 'Retângulo' }).click()
await desenhar(0.3, 0.3, 0.7, 0.7)
await editor.getByRole('button', { name: 'Amarelo' }).click()
await editor.getByRole('button', { name: 'Seta' }).click()
await desenhar(0.1, 0.9, 0.4, 0.5)
confere((await nMarcas()) === 2, `retângulo e seta desenhados: ${await nMarcas()}`)
await editor.getByRole('button', { name: 'Desfazer' }).click()
confere((await nMarcas()) === 1, 'desfazer tira a última marca')
await editor.getByRole('button', { name: 'Texto' }).click()
await editor.getByLabel('Texto da marca').fill('folga')
const b = await pg.locator('.marcas-tela').boundingBox()
await pg.mouse.click(b.x + b.width * 0.1, b.y + b.height * 0.1)
confere((await nMarcas()) === 2 && (await editor.locator('.marcas-tela text').first().textContent()) === 'folga', 'texto curto colocado com um clique')
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-editor.png` })
await editor.getByRole('button', { name: 'Salvar' }).click()
await pg.waitForTimeout(1200)
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-previa.png` })
const naPrevia = () => pg.locator('.area-livre').first().locator('.marcas-svg [data-marca]').count()
confere((await editor.count()) === 0 && (await naPrevia()) === 2, `marcas na prévia: ${await naPrevia()}`)
confere((await tamanho()) === antes && antes > 0, `imagem guardada não muda (${antes} bytes)`)

// cancelar descarta; remover a marca selecionada
await linhaImg.getByRole('button', { name: /^Marcar/ }).click()
await editor.getByRole('button', { name: 'Retângulo' }).click()
await desenhar(0.05, 0.05, 0.2, 0.2)
await editor.getByRole('button', { name: 'Cancelar' }).click()
await pg.waitForTimeout(500)
confere((await naPrevia()) === 2, 'cancelar descarta o que foi desenhado')
await linhaImg.getByRole('button', { name: /^Marcar/ }).click()
await editor.locator('.marcas-tela [data-marca][data-tipo="texto"]').click()
await editor.getByRole('button', { name: 'Remover marca' }).click()
confere((await nMarcas()) === 1, 'remover tira a marca selecionada')
await editor.getByRole('button', { name: 'Salvar' }).click()
await pg.waitForTimeout(1200)
confere((await naPrevia()) === 1, 'marcação continua editável depois (texto removido)')

// Word: a marca é queimada na figura (vermelho na borda do retângulo) e só quando existe
const px = await pg.evaluate(async (id) => {
  const { blobImagem, imagemNaCaixa } = await import('/src/lib/imagens.ts')
  const blob = await blobImagem(id)
  const ret = [{ id: 'r', tipo: 'retangulo', cor: 'vermelho', x1: 10, y1: 10, x2: 90, y2: 90 }]
  const cor = async (marcas) => {
    const bmp = await createImageBitmap(await imagemNaCaixa(blob, 50, 25, 'conter', marcas))
    const c = new OffscreenCanvas(bmp.width, bmp.height)
    const g = c.getContext('2d')
    g.drawImage(bmp, 0, 0)
    // borda esquerda do retângulo: x = 15,87 + 20 × 1,81; meio da altura
    return [...g.getImageData(52, 98, 1, 1).data.slice(0, 3)]
  }
  return { com: await cor(ret), sem: await cor(undefined) }
}, idImg)
confere(px.com[0] > 170 && px.com[1] < 90 && px.sem[1] > 200, `Word: marca queimada na figura ${JSON.stringify(px)}`)

// colar de Office (texto + imagem no clipboard) num campo de texto: é texto, não vira imagem
const office = await pg.evaluate(async () => {
  const ta = [...document.querySelectorAll('textarea')].find((t) => t.offsetParent)
  ta.focus()
  const c = document.createElement('canvas')
  c.width = 20
  c.height = 10
  const b = await new Promise((ok) => c.toBlob(ok, 'image/png'))
  const dt = new DataTransfer()
  dt.setData('text/plain', 'A1\tB1')
  dt.items.add(new File([b], 'celulas.png', { type: 'image/png' }))
  const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true })
  ta.dispatchEvent(ev)
  await new Promise((ok) => setTimeout(ok, 800))
  return { bloqueou: ev.defaultPrevented, imagens: document.querySelectorAll('li[data-img-id]').length }
})
confere(!office.bloqueou && office.imagens === 1, `colar células do Excel num campo de texto não vira imagem ${JSON.stringify(office)}`)

// Ctrl+Z no editor desfaz só a marca (não o relatório), e fechar sem querer pede confirmação
await linhaImg.getByRole('button', { name: /^Marcar/ }).click()
await editor.getByRole('button', { name: 'Retângulo' }).click()
const nImgs = await pg.locator('li[data-img-id]').count()
await desenhar(0.05, 0.05, 0.3, 0.3)
await pg.keyboard.press('Control+z')
await pg.waitForTimeout(600)
confere((await editor.count()) === 1 && (await nMarcas()) === 1 && (await pg.locator('li[data-img-id]').count()) === nImgs && (await naPrevia()) === 1, `Ctrl+Z no editor desfaz só a marca (prévia: ${await naPrevia()})`)
await desenhar(0.05, 0.05, 0.3, 0.3)
let perguntou = 0
const recusar = (d) => (perguntou++, d.dismiss())
pg.on('dialog', recusar)
await pg.mouse.click(5, 5) // fora da janela
await pg.keyboard.press('Escape')
await pg.waitForTimeout(500)
pg.off('dialog', recusar)
confere(perguntou === 2 && (await editor.count()) === 1 && (await nMarcas()) === 2, `clique fora / Esc com marcas novas perguntam antes de descartar (${perguntou})`)
await editor.getByRole('button', { name: 'Cancelar' }).click()

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
