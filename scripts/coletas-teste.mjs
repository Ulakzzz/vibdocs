// Teste da leitura da última coleta em segundo plano (lerColetas) com um banco real, numa pasta falsa
// com a mesma estrutura da pasta do SharePoint. Uso: node scripts/coletas-teste.mjs <arquivo.mdb>
import { chromium } from 'playwright-core'

const [arquivo] = process.argv.slice(2)
const nav = await chromium.launch({ channel: 'msedge' })
const pg = await nav.newPage()
const erros = []
pg.on('pageerror', (e) => erros.push(e.message))
await pg.goto('http://localhost:5173/?demo=simples')
await pg.evaluate(() => {
  const i = Object.assign(document.createElement('input'), { type: 'file', id: 'teste-mdb' })
  document.body.append(i)
})
await pg.setInputFiles('#teste-mdb', arquivo)
const r = await pg.evaluate(async () => {
  const f = document.querySelector('#teste-mdb').files[0]
  // pasta falsa: só o que lerColetas usa (getDirectoryHandle / getFileHandle / getFile)
  const pasta = (filhos) => ({
    async getDirectoryHandle(n) { if (!filhos[n] || filhos[n] instanceof File) throw new DOMException('não existe', 'NotFoundError'); return pasta(filhos[n]) },
    async getFileHandle(n) { if (!(filhos[n] instanceof File)) throw new DOMException('não existe', 'NotFoundError'); return { getFile: async () => filhos[n] } },
  })
  const raiz = pasta({ 'Banco de Dados - Vibração': { Jeceaba: { [f.name]: f }, Outra: { [f.name]: f } } })
  const { BancoAberto } = await import('/src/lib/omnitrend/cliente.ts')
  const { lerColetas } = await import('/src/lib/omnitrend/lerColetas.ts')
  const b = await BancoAberto.abrir(f, f.name, f.lastModified)
  const maq = b.maquinas().find((m) => b.ultimaColeta(m.id) > 0)
  const esperado = b.ultimaColeta(maq.id)
  b.fechar()
  const progresso = []
  const t0 = performance.now()
  const grupos = new Map([
    [`Jeceaba/${f.name}`, [{ tag: 'TAG-1', no: maq.id }]],
    ['Jeceaba/NAO-EXISTE.mdb', [{ tag: 'TAG-2', no: 1 }]],
  ])
  const res1 = await lerColetas(raiz, grupos, (i, n, nome) => progresso.push(`${i}/${n} ${nome}`), new AbortController().signal)
  const t1 = performance.now()
  const res2 = await lerColetas(raiz, grupos, () => {}, new AbortController().signal) // segunda vez: do cache
  // cancelar no meio da leitura de um banco ainda não lido: volta logo, sem datas
  const ctrl = new AbortController()
  setTimeout(() => ctrl.abort(), 300)
  const t3 = performance.now()
  const res3 = await lerColetas(raiz, new Map([[`Outra/${f.name}`, [{ tag: 'TAG-3', no: maq.id }]]]), () => {}, ctrl.signal)
  const s3 = (performance.now() - t3) / 1000
  const t2 = performance.now()
  return {
    ok: res1.datas['TAG-1']?.getTime() === esperado * 1000,
    falhas: res1.falhas,
    progresso,
    s1: ((t1 - t0) / 1000).toFixed(1),
    s2: ((t2 - t1) / 1000).toFixed(2),
    cache: res2.datas['TAG-1']?.getTime() === esperado * 1000,
    cancelou: !res3.datas['TAG-3'] && res3.falhas.length === 0 && s3 < 2,
    s3: s3.toFixed(2),
  }
})
console.log(JSON.stringify(r))
const ok = r.ok && r.cache && r.cancelou && r.falhas.length === 1 && r.falhas[0].banco === 'NAO-EXISTE.mdb' && r.falhas[0].motivo === 'ausente' && erros.length === 0
console.log(ok ? 'ok: última coleta lida em segundo plano, banco ausente vira falha, segunda leitura do cache' : `FALHA ${erros.join(' | ')}`)
await nav.close()
process.exit(ok ? 0 : 1)
