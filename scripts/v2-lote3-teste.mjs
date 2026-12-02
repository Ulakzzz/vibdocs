// Teste do acesso por usina: conta nova aguarda aprovação; o admin aprova e libera só Jeceaba; o técnico só vê Jeceaba.
// Contas ficam no navegador (sem pasta). Uso: node scripts/v2-lote3-teste.mjs [url-base]
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const base = process.argv[2] ?? 'http://localhost:5173/'
const nav = await chromium.launch({ channel: 'msedge' })
const pg = await (await nav.newContext({ viewport: { width: 1500, height: 1000 } })).newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
pg.on('dialog', (d) => (d.type() === 'prompt' ? d.accept('Tecnico Teste') : d.accept()))
let falhas = 0
const confere = (ok, msg) => {
  console.log(`${ok ? 'ok   ' : 'FALHA'} ${msg}`)
  if (!ok) falhas++
}
const campo = (rotulo) => pg.locator('label', { hasText: rotulo }).locator('input, select').first()
const criar = async (nome, senha) => {
  await campo('Nome de exibição').fill(nome)
  const senhas = pg.locator('input[type=password]')
  await senhas.nth(0).fill(senha)
  await senhas.nth(1).fill(senha)
  await pg.getByRole('button', { name: 'Criar e entrar' }).click()
}
const entrar = async (nome, senha) => {
  await campo('Seu nome').selectOption({ label: nome })
  await pg.locator('input[type=password]').first().fill(senha)
  await pg.locator('form button[type=submit]').first().click()
}
const sair = async (nome) => {
  const botao = pg.getByRole('button', { name: 'Sair da conta' })
  if (!(await botao.isVisible())) await pg.locator(`summary[title="${nome}"]`).click()
  await botao.click()
}

await pg.goto(base)
const planilha = await readFile(new URL('./fixtures/controle-ficticio.xlsx', import.meta.url))
await pg.locator('input[type=file][accept=".xlsx"]').setInputFiles({ name: 'Planilha de Controle Mineração - Novembro 2026.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: planilha })
await pg.getByRole('heading', { name: 'Primeira conta' }).waitFor()
await criar('Admin Teste', 'senha-admin')
await pg.waitForTimeout(1500)
await sair('Admin Teste')
await pg.getByRole('button', { name: 'Criar conta' }).click()
await criar('Tecnico Teste', 'senha-tec')
confere(await pg.getByRole('status').filter({ hasText: 'Peça ao administrador para aprovar' }).waitFor({ timeout: 8000 }).then(() => true, () => false), 'conta nova fica aguardando aprovação')
confere((await campo('Seu nome').locator('option', { hasText: 'Tecnico Teste' }).count()) === 0, 'conta pendente não aparece na lista de login')
confere(await pg.getByText('Aguardando aprovação do administrador: Tecnico Teste').isVisible(), 'login explica quem aguarda aprovação')

await entrar('Admin Teste', 'senha-admin')
confere(await pg.getByText(/Tecnico Teste criou conta e aguarda sua aprovação/).first().waitFor({ timeout: 8000 }).then(() => true, () => false), 'admin é avisado da conta aguardando')
await pg.waitForTimeout(1500)
await pg.locator('summary[title="Admin Teste"]').click()
await pg.waitForTimeout(400)
await pg.getByRole('button', { name: 'Usuários e acesso' }).click()
const linha = pg.locator('tr', { hasText: 'Tecnico Teste' })
await pg.waitForTimeout(1500)
await pg.screenshot({ path: process.env.FOTO ?? 'nul' }).catch(() => {})
confere(await linha.getByText('aguardando aprovação').waitFor({ timeout: 8000 }).then(() => true, () => false), 'admin vê a conta aguardando')
await linha.getByRole('button', { name: 'Aprovar' }).click()
await linha.getByText('aguardando aprovação').waitFor({ state: 'detached', timeout: 10000 })
await pg.waitForTimeout(1500)
await linha.getByRole('group', { name: 'Usinas de Tecnico Teste' }).getByLabel('Jeceaba').check({ timeout: 15000 })
await pg.waitForTimeout(500)
await pg.keyboard.press('Escape')
const fechar = pg.getByRole('button', { name: /^fechar$/i }).first()
if (await fechar.isVisible().catch(() => false)) await fechar.click()
await sair('Admin Teste')

await entrar('Tecnico Teste', 'senha-tec')
await pg.waitForTimeout(1500)
const inicio = pg.getByRole('button', { name: /^Início/ }).first()
if (await inicio.count()) await inicio.click()
const cartoes = await pg.locator('span.titulo.text-2xl').allInnerTexts()
const usinas = ['Barreiro', 'Jeceaba', 'Mineração'].filter((u) => cartoes.some((t) => t.trim() === u))
confere(usinas.length === 1 && usinas[0] === 'Jeceaba', `técnico só vê Jeceaba no início: ${usinas.join(', ')}`)
// apagar conta (confirmação dupla: aviso + digitar o nome)
const fecharTec = pg.locator('summary[title="Tecnico Teste"]')
await fecharTec.click()
await pg.getByRole('button', { name: 'Sair da conta' }).click()
await entrar('Admin Teste', 'senha-admin')
await pg.waitForTimeout(1500)
await pg.locator('summary[title="Admin Teste"]').click()
await pg.waitForTimeout(400)
await pg.getByRole('button', { name: /Usuários e acesso/ }).click()
await pg.locator('tr', { hasText: 'Tecnico Teste' }).getByRole('button', { name: 'Apagar' }).click()
confere(await pg.locator('tr', { hasText: 'Tecnico Teste' }).waitFor({ state: 'detached', timeout: 8000 }).then(() => true, () => false), 'admin apaga a conta com confirmação dupla')

confere(erros.length === 0, `sem erros na página ${erros.slice(0, 3).join(' | ')}`)
await nav.close()
process.exit(falhas ? 1 : 0)
