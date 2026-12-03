// Teste da v5: vários clientes e unidades (multiempresa) na demonstração completa.
// Uso: node scripts/v5-clientes-teste.mjs [url]   (servidor: npm run dev -- --port 5173)
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5173/'
const nav = await chromium.launch({ channel: 'msedge' })
const ctx = await nav.newContext({ viewport: { width: 1440, height: 950 } })
const pg = await ctx.newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
pg.on('dialog', (d) => d.accept())
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const trilho = (nome) => pg.locator(`aside button[aria-label="${nome}"]`)
/** lê um arquivo da pasta da demonstração (OPFS) pelo caminho; "*" = última subpasta em ordem alfabética */
const ler = (caminho) =>
  pg.evaluate(async (partes) => {
    let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vibdocs-demo')
    for (const n of partes.slice(0, -1)) {
      if (n === '*') {
        const l = []
        for await (const k of d.keys()) l.push(k)
        d = await d.getDirectoryHandle(l.sort().at(-1))
      } else d = await d.getDirectoryHandle(n)
    }
    return JSON.parse(await (await (await d.getFileHandle(partes.at(-1))).getFile()).text())
  }, caminho)

await pg.goto(`${base}?demo`)
await pg.getByText(/(Bom dia|Boa tarde|Boa noite), Ana\./).waitFor({ timeout: 90000 })

// 1. início: as unidades dos dois clientes, com o nome do cliente no cartão
await pg.locator('.cartao-usina').nth(3).waitFor({ timeout: 20000 })
const cartoes = await pg.locator('.cartao-usina').allInnerTexts()
confere(cartoes.length === 4, `quatro unidades com rotas (${cartoes.length})`)
const sul = cartoes.find((t) => t.includes('Fábrica Sul')) ?? ''
confere(/Alimentos Exemplo/i.test(sul), 'cartão da Fábrica Sul mostra o cliente')
confere(cartoes.some((t) => /Vallourec/i.test(t) && /Barreiro/.test(t)), 'cartão de Barreiro mostra a Vallourec')

// 2. relatórios da Fábrica Sul com o código, o contrato e a cidade do outro cliente
const cal = await ler(['VibDocs', 'rascunhos', 'Fábrica Sul', '*', '*', 'CAL', 'relatorio.json'])
confere(/^AEX-CAL-\d{4}\d{2}$/.test(cal.codigo), `código pelo padrão do cliente (${cal.codigo})`)
confere(cal.contrato === 'Alimentos Exemplo S.A.' && cal.cidade === 'Curitiba', `contrato e cidade (${cal.contrato} / ${cal.cidade})`)
const aci = await ler(['VibDocs', 'rascunhos', 'Barreiro', '*', '*', 'ACI', 'relatorio.json'])
confere(/^ACI-446V\d{6}$/.test(aci.codigo) && aci.contrato === 'Vallourec', `Vallourec continua igual (${aci.codigo})`)

// 3. painel da unidade nova
await pg.locator('.cartao-usina', { hasText: 'Fábrica Sul' }).click()
await pg.locator('.painel-usina table').waitFor({ timeout: 20000 })
const areas = await pg.locator('.painel-usina tbody tr').allInnerTexts()
confere(areas.some((t) => t.includes('CAL')) && areas.some((t) => t.includes('EMB')), `painel da Fábrica Sul com as áreas CAL e EMB (${areas.length})`)

// 4. Cadastros → Clientes e unidades: cadastrar uma unidade nova
await trilho('Cadastros').click()
await pg.getByRole('tab', { name: 'Clientes e unidades' }).or(pg.getByRole('button', { name: 'Clientes e unidades' })).first().click()
const secoes = pg.locator('section[aria-label^="Cliente "]')
await secoes.first().waitFor()
confere((await secoes.count()) === 2, `dois clientes no cadastro (${await secoes.count()})`)
const exemplo = secoes.nth(1)
await exemplo.getByRole('button', { name: '+ Unidade' }).click()
await exemplo.getByLabel('Nome da unidade').last().fill('Fábrica Norte')
await exemplo.getByLabel('Cidade de Fábrica Norte').fill('Joinville')
await pg.getByRole('button', { name: 'Salvar clientes e unidades' }).click()
confere(!(await exemplo.getByLabel('Nome da unidade').first().isEditable()), 'nome de unidade já gravada não pode ser mudado (é a pasta)')
await pg.waitForTimeout(800)
const cfg = await ler(['VibDocs', 'config', 'clientes.json'])
const un = cfg.clientes[1]?.unidades.map((u) => u.nome) ?? []
confere(un.includes('Fábrica Norte'), `unidade gravada em VibDocs/config/clientes.json (${un.join(', ')})`)
await pg.locator('aside button[title="Início"]').click()
await pg.locator('.cartao-usina', { hasText: 'Fábrica Norte' }).waitFor({ timeout: 10000 })
confere(true, 'a unidade nova aparece no início sem recarregar')

// 5. histórico preditivo fictício (sem o site real, sem iframe)
await pg.locator('aside button[title^="Histórico"]').click()
await pg.locator('[data-historico-demo] .tabela-historico tbody tr').first().waitFor({ timeout: 10000 })
confere(!(await pg.locator('iframe.historico-quadro').count()), 'na demonstração o Histórico não abre o site real')
await pg.getByLabel('Buscar no histórico').fill('demo-aci-030')
await pg.getByText(/relatório\(s\)\./).waitFor()
const tags = await pg.locator('.tabela-historico tbody tr').evaluateAll((l) => l.map((x) => x.getAttribute('data-tag')))
confere(tags.length > 0 && tags.every((t) => t === 'DEMO-ACI-030'), `busca pela TAG (${tags.length} relatórios)`)
await pg.locator('.tabela-historico tbody tr').first().click()
const tecs = await pg.locator('.painel-equip-hist .faixa-tec[data-tecnica]').evaluateAll((l) => l.map((x) => x.getAttribute('data-tecnica')))
confere(tecs.includes('vibracao') && tecs.length >= 2, `linha do tempo do equipamento com várias técnicas (${tecs.join(', ')})`)
const datas = await pg.locator('.tabela-historico tbody td:first-child').allInnerTexts()
const hoje = new Date()
confere(datas.every((d) => new Date(d.split('/').reverse().join('-')) <= hoje), 'nenhum relatório com data futura')

// 6. banco de vibração fictício: abre como um .mdb real, com vínculos, tendência e espectro
await pg.locator('aside button[title^="Banco"]').click()
await pg.getByRole('button', { name: /CAL › CAL \(DEMO\)/ }).click()
await pg.getByText('Em alerta').waitFor({ timeout: 20000 })
await pg.locator('main button', { hasText: 'BOMBA ALIMENTACAO CALDEIRA 1' }).first().click()
await pg.getByText('FREQUÊNCIAS DE FALHA', { exact: false }).waitFor({ timeout: 20000 })
confere(await pg.getByText(/alarme 7,10/).first().isVisible(), 'banco fictício: tendência com limites e espectro com cinemática')
confere(/Vínculos TAG ↔ banco \(\d{2,}\)/.test(await pg.locator('main', { hasText: 'Vínculos TAG' }).innerText()), 'vínculos TAG ↔ máquina já prontos')

// 7. cliente da outra empresa só vê a fábrica dele no portal
await pg.locator('.faixa-demo select').selectOption('demo-fernanda')
await pg.locator('.portal-cliente').waitFor({ timeout: 20000 })
await pg.locator('.cartao-portal .medidor-saude').first().waitFor({ timeout: 30000 })
const portal = await pg.locator('.cartao-portal').allInnerTexts()
confere(portal.length === 1 && /Fábrica Sul/.test(portal[0]), `portal da Fernanda: só a Fábrica Sul (${portal.length})`)

confere(!erros.length, `sem erros na página ${erros.join(' | ')}`)
await nav.close()
console.log(falhas ? `${falhas} falha(s)` : 'tudo ok')
process.exitCode = falhas ? 1 : 0
