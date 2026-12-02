// Teste do lote 1 da v3: sinais de presença, pedido de eco, rostos nos cartões, aviso de área e selo da nuvem.
// Pasta falsa no OPFS do navegador (mesma estrutura da pasta do SharePoint) e uma conta de teste criada pelo próprio site.
// Uso: node scripts/v3-sinais-teste.mjs [url]   (servidor: npx vite --port 5173)
import { chromium } from 'playwright-core'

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
await pg.clock.install()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const SENHA = 'teste-sinais-123'

await pg.goto(url)
// pasta limpa + conta de teste (primeira conta = administrador ativo)
const eu = await pg.evaluate(async (senha) => {
  const opfs = await navigator.storage.getDirectory()
  await opfs.removeEntry('raiz', { recursive: true }).catch(() => {})
  const raiz = await window.__raizTeste()
  const { criarConta, repoPasta } = await import('/src/lib/usuarios.ts')
  const u = await criarConta(repoPasta(raiz), { nome: 'Teste Sinais', email: '', cargo: '', senha })
  return u.id
}, SENHA)
await pg.reload()
await pg.getByRole('button', { name: /Escolher pasta/ }).click()
await pg.waitForTimeout(1500)
await pg.locator('select').first().selectOption(eu)
await pg.locator('input[type=password]').fill(SENHA)
await pg.getByRole('button', { name: /^Entrar/ }).click()
await pg.waitForTimeout(3000)

const pc = await pg.evaluate(() => localStorage.getItem('vibdocs.pc'))
const chave = `${eu}-${pc}`
const ler = (caminho) =>
  pg.evaluate(async (partes) => {
    let d = await window.__raizTeste()
    for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p)
    return JSON.parse(await (await (await d.getFileHandle(partes.at(-1))).getFile()).text())
  }, caminho)
const gravar = (caminho, obj) =>
  pg.evaluate(
    async ([partes, txt]) => {
      let d = await window.__raizTeste()
      for (const p of partes.slice(0, -1)) d = await d.getDirectoryHandle(p, { create: true })
      const w = await (await d.getFileHandle(partes.at(-1), { create: true })).createWritable()
      await w.write(txt)
      await w.close()
    },
    [caminho, JSON.stringify(obj)],
  )

// Tarefa 2: arquivos gravados
const sinal = await ler(['VibDocs', 'sinais', `${chave}.json`]).catch(() => undefined)
confere(sinal?.id === eu && sinal?.nome === 'Teste Sinais' && !!sinal?.enviadoEm && !!sinal?.onde, `sinal de presença gravado ${JSON.stringify(sinal)}`)
const pedido = await ler(['VibDocs', 'sinais', 'pedidos', `${chave}.json`]).catch(() => undefined)
confere(!!pc && pedido?.id === chave && typeof pedido?.seq === 'number', `pedido de eco gravado ${JSON.stringify(pedido)}`)

if (process.argv.includes('--so-arquivos')) {
  await nav.close()
  process.exit(falhas ? 1 : 0)
}

// Tarefa 3: rosto de outra pessoa no cartão da usina, aviso na mesma área, selo
const agora = () => new Date().toISOString()
await gravar(['VibDocs', 'sinais', 'outra.json'], { id: 'outra', nome: 'Ana Souza', papel: 'tecnico', usina: 'Barreiro', area: 'RKL', onde: 'relatório RKL', enviadoEm: agora() })
await gravar(['VibDocs', 'sinais', 'velho.json'], { id: 'velho', nome: 'Velho', papel: 'tecnico', usina: 'Barreiro', onde: 'início', enviadoEm: new Date(Date.now() - 10 * 60000).toISOString() })
await pg.evaluate(() => window.dispatchEvent(new Event('vibdocs:sinais')))
await pg.waitForTimeout(800)
const cartao = pg.locator('.cartao-usina-caixa', { hasText: 'Barreiro' })
const rostos = cartao.getByLabel('1 online')
confere((await rostos.count()) === 1, 'cartão de Barreiro mostra 1 online (o sinal antigo não conta)')
confere((await pg.locator('button [aria-label="1 online"]').count()) === 0, 'rostos fora do botão do cartão (HTML válido, teclado alcança o balão)')
await rostos.hover()
await pg.waitForTimeout(300)
const balao = await pg.locator('.rostos-balao').first().textContent().catch(() => '')
confere(/Ana Souza · relatório RKL/.test(balao ?? ''), `balão diz onde a pessoa está: ${balao}`)
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-inicio.png` })
confere((await pg.locator('.cartao-usina-caixa', { hasText: 'Mineração' }).getByLabel(/online/).count()) === 0, 'Mineração sem ninguém online')

const selo = pg.locator('.selo-nuvem')
confere(/verificando/i.test((await selo.textContent()) ?? ''), `selo começa verificando: ${await selo.textContent()}`)
const p2 = await ler(['VibDocs', 'sinais', 'pedidos', `${chave}.json`])
await gravar(['VibDocs', 'sinais', 'eco', `${chave}.json`], { id: chave, seq: p2.seq, recebidoNaNuvem: agora() })
await pg.evaluate(() => window.dispatchEvent(new Event('vibdocs:sinais')))
await pg.waitForTimeout(800)
confere(/salvo na nuvem/i.test((await selo.textContent()) ?? ''), `eco volta → verde: ${await selo.textContent()}`)

// mesma área: o sinal da outra pessoa na área aberta aparece no relatório
await gravar(['VibDocs', 'sinais', 'outra.json'], { id: 'outra', nome: 'Ana Souza', papel: 'tecnico', usina: 'Mineração', area: '', onde: 'usina Mineração', enviadoEm: agora() })
await pg.getByRole('button', { name: /Mineração/ }).first().click()
await pg.waitForTimeout(1500)
await pg.evaluate(() => window.dispatchEvent(new Event('vibdocs:sinais')))
await pg.waitForTimeout(800)
const aviso = await pg.locator('.aviso-mesma-area').textContent().catch(() => '')
confere(/Ana Souza também está/.test(aviso ?? ''), `aviso de mesma usina/área: ${aviso}`)
if (process.env.FOTO) await pg.screenshot({ path: `${process.env.FOTO}-area.png` })

// sem eco há mais de 20 min → âmbar: o relógio da página anda 31 min (pedidos novos aos 10, 20 e 30 min, nenhum respondido)
await pg.clock.runFor('31:00')
await pg.waitForTimeout(1500)
await pg.evaluate(() => window.dispatchEvent(new Event('vibdocs:sinais')))
await pg.waitForTimeout(800)
confere(/não está enviando/i.test((await selo.textContent()) ?? ''), `sem eco há mais de 20 min → âmbar: ${await selo.textContent()}`)

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
