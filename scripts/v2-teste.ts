// Testes das funções puras da v2 (lote 1). Uso: npx tsx scripts/v2-teste.ts
import assert from 'node:assert/strict'
import * as rel from '../src/lib/relatorio'
import * as gut from '../src/lib/gut'
import * as herdar from '../src/lib/herdar'
import * as secoes from '../src/lib/secoes'
import * as titulos from '../src/lib/titulosModelo'
import * as cadastro from '../src/lib/cadastro'
import * as coletas from '../src/lib/omnitrend/coletas'
import * as usuarios from '../src/lib/usuarios'
import * as pasta from '../src/lib/pasta'
import * as sinais from '../src/lib/sinais'
import * as painel from '../src/lib/painelUsina'
import * as linha from '../src/lib/linhaDoTempo'
import * as marcas from '../src/lib/marcas'

let ok = 0
const caso = (nome: string, f: () => void) => {
  try {
    f()
    ok++
  } catch (e) {
    console.error(`FALHOU: ${nome}\n`, e)
    process.exitCode = 1
  }
}

caso('juntarParagrafo: padrão e técnico em linhas separadas', () => {
  assert.equal(rel.juntarParagrafo('A.', 'B.'), 'A.\nB.')
  assert.equal(rel.juntarParagrafo('A.', '  '), 'A.')
  assert.equal(rel.juntarParagrafo('', 'B.'), 'B.')
})

caso('linhasGut: GUT em duas linhas (título e conta), sem quebra dentro de cada uma', () => {
  const base = { equipamento: '', dataMedicao: '', reincidenteDesde: '', notasPR: '', eixos: [], imagens: [] }
  const nb = (s: string) => s.replace(/ /g, ' ')
  assert.deepEqual(gut.linhasDoGut({ modo: 'Rigidez estrutural', g: 3, u: 4, t: 5, criticidade: 'P' }), [
    nb('GUT (Rigidez estrutural)'),
    nb('(G:3) x (U:4) x (T:5) = 60'),
  ])
  assert.equal(gut.linhasDoGut({ modo: '', g: 3, u: 4, t: 5, criticidade: 'A' }), undefined)
  assert.equal(gut.linhasDoGut(undefined), undefined)
  void base
})

caso('mesAnterior', () => {
  assert.equal(herdar.mesAnterior('2026-01'), '2025-12')
  assert.equal(herdar.mesAnterior('2026-11'), '2026-10')
})

caso('herdarAnomalias: copia só equipamentos do mês novo, sem sobrescrever', () => {
  const eixo = (s: string) => ({ id: 'e1', nome: 'Motor', falha: 'f1', situacaoPadrao: 'Padrão.', recomendacaoPadrao: 'Rec.', situacaoTecnico: s, recomendacaoTecnico: '' })
  const anom = (s: string) => ({
    equipamento: 'Eq',
    dataMedicao: '10/11/26',
    reincidenteDesde: '01/01/26',
    notasPR: '123',
    eixos: [eixo(s)],
    imagens: [{ id: 'img1', slot: 'foto' as const, nome: 'f.jpg', ajuste: 'conter' as const }],
    observacoes: 'Obs',
    finalizada: true,
    gut: { modo: 'Rolamento', g: 2, u: 2, t: 2, criticidade: 'A' as const },
  })
  const eq = (local: string) => ({ local, descricao: local, condicao: '3' })
  const anterior = { anomalias: { A: anom('Velho A'), B: anom('Velho B') } } as unknown as rel.Relatorio
  const novo = { equipamentos: [eq('A'), eq('C')], anomalias: {} } as unknown as rel.Relatorio
  const r1 = herdar.herdarAnomalias(novo, anterior, false)
  assert.equal(r1.copiadas, 1)
  assert.equal(r1.ignoradas, 0)
  const a = r1.relatorio.anomalias.A
  assert.equal(a.eixos[0].situacaoTecnico, 'Velho A')
  assert.equal(a.gut?.modo, 'Rolamento')
  assert.equal(a.observacoes, 'Obs')
  assert.equal(a.notasPR, '123')
  assert.equal(a.imagens.length, 1)
  assert.equal(a.dataMedicao, '')
  assert.equal(a.finalizada, false)
  assert.equal(a.reincidenteDesde, '')
  assert.equal(r1.relatorio.anomalias.C, undefined)
  assert.equal(r1.relatorio.anomalias.B, undefined)

  const jaPreenchido = { equipamentos: [eq('A')], anomalias: { A: anom('Novo A') } } as unknown as rel.Relatorio
  const r2 = herdar.herdarAnomalias(jaPreenchido, anterior, false)
  assert.equal(r2.copiadas, 0)
  assert.equal(r2.ignoradas, 1)
  assert.equal(r2.relatorio.anomalias.A.eixos[0].situacaoTecnico, 'Novo A')
  const r3 = herdar.herdarAnomalias(jaPreenchido, anterior, true)
  assert.equal(r3.copiadas, 1)
  assert.equal(r3.relatorio.anomalias.A.eixos[0].situacaoTecnico, 'Velho A')
})

caso('secaoLigada: padrão ligado; resumo segue incluirResumo', () => {
  const r = {} as rel.Relatorio
  assert.equal(secoes.secaoLigada(r, 'tendencia'), true)
  assert.equal(secoes.secaoLigada(r, 'gut'), true)
  assert.equal(secoes.secaoLigada(r, 'resumo'), false)
  assert.equal(secoes.secaoLigada({ incluirResumo: true } as rel.Relatorio, 'resumo'), true)
  assert.equal(secoes.secaoLigada({ incluirResumo: true, secoes: { resumo: false } } as rel.Relatorio, 'resumo'), false)
  assert.equal(secoes.secaoLigada({ secoes: { execucao: false } } as rel.Relatorio, 'execucao'), false)
})

caso('imagensVisiveis: tira só as imagens das seções desligadas', () => {
  const img = (id: string, slot: rel.Slot) => ({ id, slot, nome: id, ajuste: 'conter' as const })
  const a = { imagens: [img('t', 'tendencia'), img('e', 'espectro'), img('f', 'foto')] } as unknown as rel.Anomalia
  assert.deepEqual(secoes.imagensVisiveis({ secoes: { tendencia: false } } as rel.Relatorio, a).map((x) => x.id), ['e', 'f'])
  assert.deepEqual(secoes.imagensVisiveis({} as rel.Relatorio, a).map((x) => x.id), ['t', 'e', 'f'])
})

caso('numeracao dos títulos acompanha as seções ligadas', () => {
  assert.deepEqual(secoes.numeracao({} as rel.Relatorio), { quadro: 1, execucao: 2, anomaliasInd: 3, dados: 4, anomalias: 5 })
  assert.deepEqual(secoes.numeracao({ secoes: { execucao: false } } as rel.Relatorio), { quadro: 1, anomaliasInd: 2, dados: 3, anomalias: 4 })
  assert.deepEqual(secoes.numeracao({ incluirIndicadores: false } as rel.Relatorio), { quadro: 1, dados: 2, anomalias: 3 })
  assert.deepEqual(secoes.numeracao({ secoes: { quadro: false, equipUtilizados: false, equipe: false } } as rel.Relatorio), { execucao: 1, anomaliasInd: 2, anomalias: 3 })
  assert.equal(secoes.secaoLigada({ incluirIndicadores: false } as rel.Relatorio, 'tiposFalha'), false)
})

caso('ehTitulo: só parágrafos curtos que são o título (não texto corrido)', () => {
  const re = /Equipe T[ée]cnica/i
  assert.equal(titulos.ehTitulo('4.2 Equipe Técnica', re), true)
  assert.equal(titulos.ehTitulo('Equipe Técnica', re), true)
  assert.equal(titulos.ehTitulo('A equipe técnica da MGS realizou as medições conforme o plano de manutenção.', re), false)
  assert.equal(titulos.ehTitulo('Condição dos equipamentos da rota', /Condi[çc][ãa]o dos equipamentos/i), true)
  assert.equal(titulos.ehTitulo('Foi avaliada a condição dos equipamentos de cada rota da área.', /Condi[çc][ãa]o dos equipamentos/i), false)
})

caso('novoPrefixo: só troca quando o número muda', () => {
  assert.equal(titulos.novoPrefixo('4.1 Equipamentos utilizados', '4.1'), undefined)
  assert.equal(titulos.novoPrefixo('4.2 Equipe Técnica', '3.1'), '3.1 Equipe Técnica')
  assert.equal(titulos.novoPrefixo('5. Anomalias registradas', '5.'), undefined)
  assert.equal(titulos.novoPrefixo('5. Anomalias registradas', '3.'), '3. Anomalias registradas')
})

caso('mesclarItem: altera só os campos pedidos da TAG, sobre o cadastro atual', () => {
  const atual = { A: { nome: 'Bomba', foto: 'f1' }, B: { nota: 'de outro técnico' } }
  const c1 = cadastro.mesclarItem(atual, 'A', { nota: 'base trinca', notaAutor: 'Raul' })
  assert.deepEqual(c1.A, { nome: 'Bomba', foto: 'f1', nota: 'base trinca', notaAutor: 'Raul' })
  assert.deepEqual(c1.B, { nota: 'de outro técnico' })
  const c2 = cadastro.mesclarItem(c1, 'B', { nota: undefined })
  assert.equal(c2.B, undefined)
  assert.equal(atual.A.nome, 'Bomba')
})

caso('agruparPorBanco: um banco aberto uma vez para várias TAGs', () => {
  const v = {
    A: { banco: 'Jeceaba/X.mdb', no: 1, caminho: [], em: '' },
    B: { banco: 'Jeceaba/X.mdb', no: 2, caminho: [], em: '' },
    C: { banco: 'Barreiro/Y.mdb', no: 3, caminho: [], em: '' },
  }
  const g = coletas.agruparPorBanco(['A', 'B', 'C', 'D'], v)
  assert.deepEqual([...g.keys()], ['Jeceaba/X.mdb', 'Barreiro/Y.mdb'])
  assert.deepEqual(g.get('Jeceaba/X.mdb'), [{ tag: 'A', no: 1 }, { tag: 'B', no: 2 }])
})

caso('aplicarColetas: só preenche data vazia e marca como do banco', () => {
  const eq = (local: string) => ({ local, descricao: local, condicao: '3' })
  const r = {
    equipamentos: [eq('A'), eq('B'), eq('C')],
    anomalias: { B: { equipamento: 'B', dataMedicao: '01/11/2026', reincidenteDesde: '', notasPR: '', eixos: [], imagens: [] } },
  } as unknown as rel.Relatorio
  const res = coletas.aplicarColetas(r, { A: new Date(2026, 10, 20), B: new Date(2026, 10, 21) })
  assert.equal(res.preenchidas, 1)
  assert.equal(res.relatorio.anomalias.A.dataMedicao, '20/11/2026')
  assert.equal(res.relatorio.anomalias.A.dataMedicaoAuto, true)
  assert.equal(res.relatorio.anomalias.B.dataMedicao, '01/11/2026')
  assert.equal(res.relatorio.anomalias.B.dataMedicaoAuto, undefined)
  assert.equal(res.relatorio.anomalias.C, undefined)
})

caso('aplicarColetas: relatório de mês passado não pega coleta posterior', () => {
  const eq = (local: string) => ({ local, descricao: local, condicao: '3' })
  const r = { mesReferencia: '2026-10', equipamentos: [eq('A'), eq('B')], anomalias: {} } as unknown as rel.Relatorio
  const res = coletas.aplicarColetas(r, { A: new Date(2026, 9, 31, 23, 0), B: new Date(2026, 10, 1, 8, 0) })
  assert.equal(res.preenchidas, 1)
  assert.equal(res.relatorio.anomalias.A.dataMedicao, '31/10/2026')
  assert.equal(res.relatorio.anomalias.B, undefined)
})

caso('usinasPermitidas / podeUsina', () => {
  assert.equal(usuarios.usinasPermitidas({ papel: 'admin', usinas: ['Jeceaba'] }), null)
  assert.equal(usuarios.usinasPermitidas({ papel: 'tecnico' }), null)
  assert.equal(usuarios.usinasPermitidas({ papel: 'tecnico', usinas: [] }), null)
  assert.deepEqual(usuarios.usinasPermitidas({ papel: 'tecnico', usinas: ['Jeceaba'] }), ['Jeceaba'])
  assert.equal(usuarios.podeUsina({ papel: 'leitor', usinas: ['Jeceaba'] }, 'Barreiro'), false)
  assert.equal(usuarios.podeUsina({ papel: 'leitor', usinas: ['Jeceaba'] }, 'Jeceaba'), true)
  assert.equal(usuarios.podeUsina(undefined, 'Barreiro'), true)
})

async function casoAsync(nome: string, f: () => Promise<void>) {
  try {
    await f()
    ok++
  } catch (e) {
    console.error(`FALHOU: ${nome}\n`, e)
    process.exitCode = 1
  }
}
await casoAsync('contas novas aguardam aprovação; aprovar libera', async () => {
  let dados: usuarios.Usuario[] = []
  const repo = { onde: 'navegador' as const, ler: async () => structuredClone(dados), gravar: async (l: usuarios.Usuario[]) => void (dados = structuredClone(l)) }
  const adm = await usuarios.criarConta(repo, { nome: 'Raul', email: '', cargo: '', senha: 'segredo1' })
  assert.equal(adm.papel, 'admin')
  assert.equal(adm.ativo, true)
  const tec = await usuarios.criarConta(repo, { nome: 'Técnico', email: '', cargo: '', senha: 'segredo2' })
  assert.equal(tec.ativo, false)
  assert.equal(tec.pendente, true)
  await assert.rejects(usuarios.entrar(repo, tec.id, 'segredo2'), /aguardando a aprovação/)
  await usuarios.aprovarConta(repo, tec.id)
  assert.equal((await usuarios.entrar(repo, tec.id, 'segredo2')).nome, 'Técnico')
  await usuarios.definirUsinas(repo, tec.id, ['Jeceaba'])
  assert.deepEqual(dados.find((u) => u.id === tec.id)?.usinas, ['Jeceaba'])
  await usuarios.definirUsinas(repo, tec.id, null)
  assert.equal(dados.find((u) => u.id === tec.id)?.usinas, undefined)
})

await casoAsync('conta pendente não conta como admin nem pode ser reativada sem aprovar', async () => {
  let dados: usuarios.Usuario[] = []
  const repo = { onde: 'navegador' as const, ler: async () => structuredClone(dados), gravar: async (l: usuarios.Usuario[]) => void (dados = structuredClone(l)) }
  const adm = await usuarios.criarConta(repo, { nome: 'Raul', email: '', cargo: '', senha: 'segredo1' })
  const pend = await usuarios.criarConta(repo, { nome: 'Novo', email: '', cargo: '', senha: 'segredo2' })
  await assert.rejects(usuarios.definirAtivo(repo, pend.id, true), /aprova/i)
  await usuarios.definirPapel(repo, pend.id, 'admin')
  await assert.rejects(usuarios.definirPapel(repo, adm.id, 'tecnico'), /administrador/i)
})

caso('arquivo só na nuvem vira mensagem clara em português', () => {
  const e = new DOMException('The requested file could not be read, typically due to permission problems that have occurred after a reference to a file was acquired.', 'NotReadableError')
  assert.equal(pasta.soNaNuvem(e), true)
  assert.match(pasta.mensagemLeitura(e, 'a planilha de controle'), /OneDrive/)
  assert.equal(pasta.soNaNuvem(new Error('Cabeçalho "Local de instalação" não encontrado')), false)
  assert.equal(pasta.mensagemLeitura(new Error('Cabeçalho X'), 'a planilha'), 'Cabeçalho X')
})

await casoAsync('apagar conta: não apaga a própria nem o último admin', async () => {
  let dados: usuarios.Usuario[] = []
  const repo = { onde: 'navegador' as const, ler: async () => structuredClone(dados), gravar: async (l: usuarios.Usuario[]) => void (dados = structuredClone(l)) }
  const adm = await usuarios.criarConta(repo, { nome: 'Raul', email: '', cargo: '', senha: 'segredo1' })
  const tec = await usuarios.criarConta(repo, { nome: 'Tec', email: '', cargo: '', senha: 'segredo2' })
  await assert.rejects(usuarios.apagarConta(repo, adm.id, adm.id), /própria/)
  await usuarios.apagarConta(repo, tec.id, adm.id)
  assert.equal(dados.length, 1)
  assert.equal(dados[0].nome, 'Raul')
})

caso('GUT por falha: um por parte, o antigo vai para a primeira, o maior manda', () => {
  const ex = (id: string, nome: string, gut?: object) => ({ id, nome, falha: '', situacaoPadrao: '', recomendacaoPadrao: '', situacaoTecnico: '', recomendacaoTecnico: '', ...(gut ? { gut } : {}) })
  const base = { equipamento: '', dataMedicao: '', reincidenteDesde: '', notasPR: '', imagens: [] }
  const g = (modo: string, n: number) => ({ modo, g: n, u: n, t: n, criticidade: 'A' as const })
  const antigo = { ...base, eixos: [ex('e1', 'Motor'), ex('e2', 'Bomba')], gut: g('Rolamento', 2) } as unknown as rel.Anomalia
  assert.deepEqual(gut.gutsDe(antigo).map((x) => [x.eixoId, x.gut.modo]), [['e1', 'Rolamento']])
  const novo = { ...base, eixos: [ex('e1', 'Motor', g('Desbalanceamento', 2)), ex('e2', 'Bomba', g('Cavitação', 4)), ex('e3', 'Base')] } as unknown as rel.Anomalia
  assert.deepEqual(gut.gutsDe(novo).map((x) => x.gut.modo), ['Desbalanceamento', 'Cavitação'])
  assert.equal(gut.gutPrincipal(novo)?.modo, 'Cavitação')
  assert.deepEqual(gut.linhasGutTodas(novo).map((l) => l[0].replace(/ /g, ' ')), ['GUT (Desbalanceamento)', 'GUT (Cavitação)'])
  assert.equal(gut.gutPrincipal({ ...base, eixos: [ex('e1', 'Motor')] } as unknown as rel.Anomalia), undefined)
})

const MIN = 60000
const T0 = Date.parse('2026-12-02T12:00:00Z')
const sn = (id: string, minAtras: number, extra: Partial<sinais.Sinal> = {}): sinais.Sinal => ({
  id, nome: id, papel: 'tecnico', onde: 'início', enviadoEm: new Date(T0 - minAtras * MIN).toISOString(), ...extra,
})
caso('sinais: online filtra eu, antigos e duplicados', () => {
  const l = sinais.online([sn('eu', 0), sn('ana', 1), sn('ana', 3, { onde: 'velho' }), sn('bia', 6), sn('caio', 4.9)], 'eu', T0)
  assert.deepEqual(l.map((s) => s.id).sort(), ['ana', 'caio'])
  assert.equal(l.find((s) => s.id === 'ana')!.onde, 'início')
  assert.deepEqual(sinais.online([], 'eu', T0), [])
})
caso('sinais: estadoSelo', () => {
  const pd = (minAtras: number) => ({ id: 'eu', seq: T0 - minAtras * MIN, enviadoEm: new Date(T0 - minAtras * MIN).toISOString() })
  const eco = (seq: number) => ({ id: 'eu', seq, recebidoNaNuvem: new Date(T0).toISOString() })
  assert.equal(sinais.estadoSelo({ pasta: false, pedidos: [pd(1)], agora: T0 }), 'oculto')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [], agora: T0 }), 'verificando')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(5)], agora: T0 }), 'verificando')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(5)], eco: eco(T0 - 5 * MIN), agora: T0 }), 'ok')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(21)], agora: T0 }), 'parado')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(31), pd(21), pd(1)], eco: eco(T0 - 31 * MIN), agora: T0 }), 'parado')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(21), pd(11), pd(1)], eco: eco(T0 - 11 * MIN), agora: T0 }), 'ok')
  // eco de uma sessão antiga (seq menor que todos os meus pedidos) não deixa verde
  // revisão: eco que não responde exatamente a um pedido desta sessão (outro PC) não deixa verde
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(5)], eco: eco(T0 - 1 * MIN), agora: T0 }), 'verificando')
  // revisão: o verde precisa de prova recente (pedido respondido feito há no máximo 25 min)
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(30)], eco: eco(T0 - 30 * MIN), agora: T0 }), 'verificando')
  assert.equal(sinais.estadoSelo({ pasta: true, pedidos: [pd(5)], eco: eco(T0 - 60 * MIN), agora: T0 }), 'verificando')
})
caso('sinais: chave por computador', () => {
  assert.equal(sinais.chaveSinal('u-1', 'ab12'), 'u-1-ab12')
  assert.notEqual(sinais.chaveSinal('u-1', 'ab12'), sinais.chaveSinal('u-1', 'cd34'))
})
caso('sinais: iniciais, cor e texto', () => {
  assert.equal(sinais.iniciais('Raul Gomes'), 'RG')
  assert.equal(sinais.iniciais('antônio'), 'A')
  assert.equal(sinais.iniciais('  Ana  Maria  Souza '), 'AS')
  assert.equal(sinais.corDoId('x1'), sinais.corDoId('x1'))
  assert.match(sinais.corDoId('qualquer'), /^#[0-9A-F]{6}$/i)
  assert.equal(sinais.textoPresenca(sn('Raul', 2, { onde: 'relatório RKL' }), T0), 'Raul · relatório RKL · há 2 min')
  assert.equal(sinais.textoPresenca(sn('Raul', 0.4), T0), 'Raul · início · agora')
})

const lc = (local: string, condicao: string) => ({ local, condicao, ordem: '', descricao: '', executado: true, area: '' }) as never
const relDe = (sigla: string, conds: string[], status?: rel.StatusRelatorio) =>
  ({
    sigla,
    areaTitulo: `Área ${sigla}`,
    status,
    condicoesAnomalia: ['2', '3', '4'],
    foraDaAnalise: [],
    equipamentos: conds.map((c, i) => ({ local: `${sigla}-${i}`, descricao: '', condicao: c, executado: true })),
  }) as unknown as rel.Relatorio
caso('painel: resumo das áreas', () => {
  const linhas = [lc('AAA-1', '1'), lc('AAA-2', '4'), lc('BBB-1', '1'), lc('CCC-1', '2'), lc('CCC-2', '1')]
  const sig = (l: { local: string }) => l.local.slice(0, 3)
  const a = painel.resumoAreas(linhas, { AAA: relDe('AAA', ['4', '3', '1'], 'emitido'), BBB: relDe('BBB', ['1'], 'revisao'), DDD: 'erro' }, sig)
  assert.deepEqual(a.map((x) => [x.sigla, x.status, x.equipamentos, x.anomalias, x.alarme]), [
    ['AAA', 'emitido', 2, 2, 1],
    ['BBB', 'revisao', 1, 0, 0],
    ['CCC', 'falta', 2, 0, 0],
  ])
  assert.equal(a[0].titulo, 'Área AAA')
  assert.equal(a[2].titulo, 'CCC')
  assert.deepEqual(painel.totais(a), { faltando: 1, total: 3, anomalias: 2, alarme: 1 })
  const comErro = painel.resumoAreas(linhas, { CCC: 'erro' }, sig)
  assert.equal(comErro.find((x) => x.sigla === 'CCC')!.status, 'erro')
  // rascunho sem status = rascunho
  assert.equal(painel.resumoAreas(linhas, { BBB: relDe('BBB', ['1']) }, sig).find((x) => x.sigla === 'BBB')!.status, 'rascunho')
})
caso('painel: condições do mês usam o rascunho quando existe', () => {
  const linhas = [lc('AAA-1', '1'), lc('AAA-2', '1'), lc('BBB-1', '2'), lc('BBB-2', 'X'), lc('BBB-3', '5')]
  const sig = (l: { local: string }) => l.local.slice(0, 3)
  assert.deepEqual(painel.condicoesDoMes(linhas, { AAA: relDe('AAA', ['4', '3']) }, sig), { normal: 0, pre: 1, alerta: 1, alarme: 1, outras: 1 })
})
caso('painel: últimos meses atravessam o ano', () => {
  assert.deepEqual(painel.ultimosMeses('2026-02'), ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'])
  assert.deepEqual(painel.ultimosMeses('2026-12', 2), ['2026-11', '2026-12'])
})

const relMes = (mesRef: string, cond: string, extra: Partial<rel.Relatorio> = {}) =>
  ({
    mesReferencia: mesRef,
    codigo: `RKL-${mesRef}`,
    status: 'emitido',
    atualizadoEm: `${mesRef}-10T00:00:00Z`,
    equipamentos: [{ local: 'T-1', descricao: '', condicao: cond }],
    anomalias: {},
    ...extra,
  }) as unknown as rel.Relatorio
caso('linha do tempo: um ponto por mês, mais novo vence, sem a TAG fica de fora', () => {
  const velho = relMes('2026-10', '1', { codigo: 'VELHO', atualizadoEm: '2026-10-01T00:00:00Z' })
  const novo = relMes('2026-10', '3', { codigo: 'NOVO', atualizadoEm: '2026-10-20T00:00:00Z' })
  const semTag = relMes('2026-11', '1', { equipamentos: [{ local: 'OUTRA', descricao: '', condicao: '4' }] as never })
  const p = linha.pontosDoEquipamento([relMes('2026-12', '4'), velho, semTag, novo, relMes('2026-08', '1')], 'T-1')
  assert.deepEqual(p.map((x) => [x.mesRef, x.condicao, x.codigo]), [
    ['2026-08', '1', 'RKL-2026-08'],
    ['2026-10', '3', 'NOVO'],
    ['2026-12', '4', 'RKL-2026-12'],
  ])
  assert.equal(p[2].status, 'emitido')
})
caso('linha do tempo: GUT principal e modo de falha', () => {
  const r = relMes('2026-11', '3', {
    anomalias: { 'T-1': { eixos: [], imagens: [], gut: { modo: 'Rolamento', g: 3, u: 4, t: 5, criticidade: 'A' } } as never },
  })
  const [p] = linha.pontosDoEquipamento([r], 'T-1')
  assert.equal(p.gut, 60)
  assert.equal(p.modo, 'Rolamento')
  const [semGut] = linha.pontosDoEquipamento([relMes('2026-11', '1')], 'T-1')
  assert.equal(semGut.gut, undefined)
  assert.equal(semGut.modo, undefined)
})
caso('linha do tempo: relatório sem forma é ignorado', () => {
  const p = linha.pontosDoEquipamento([{} as rel.Relatorio, null as never, relMes('2026-09', '2')], 'T-1')
  assert.deepEqual(p.map((x) => x.mesRef), ['2026-09'])
  const comNulo = relMes('2026-10', '3', { equipamentos: [null, { local: 'T-1', descricao: '', condicao: '3' }] as never, anomalias: { 'T-1': { eixos: 'x' } } as never })
  assert.deepEqual(linha.pontosDoEquipamento([comNulo], 'T-1').map((x) => x.condicao), ['3'])
})

const mk = (tipo: string, x1: number, y1: number, x2: number, y2: number, texto?: string) => ({ id: 'm', tipo, cor: 'vermelho', x1, y1, x2, y2, texto }) as never
caso('marcas: forma da seta (linha + ponta)', () => {
  const f = marcas.formaDaMarca(mk('seta', 0, 50, 100, 50), 1000, 500) as { tipo: string; linha: number[]; ponta: number[][]; traco: number }
  assert.equal(f.tipo, 'seta')
  assert.equal(f.traco, 6)
  assert.deepEqual(f.ponta, [[1000, 250], [979, 238], [979, 262]])
  assert.deepEqual(f.linha, [0, 250, 979, 250])
  assert.equal((marcas.formaDaMarca(mk('seta', 0, 0, 10, 0), 100, 100) as { traco: number }).traco, 2) // mínimo 2 px
})
caso('marcas: retângulo e círculo normalizados', () => {
  assert.deepEqual(marcas.formaDaMarca(mk('retangulo', 80, 60, 20, 10), 200, 100), { tipo: 'retangulo', x: 40, y: 10, l: 120, a: 50, traco: 2 })
  assert.deepEqual(marcas.formaDaMarca(mk('circulo', 80, 60, 20, 10), 200, 100), { tipo: 'elipse', cx: 100, cy: 35, rx: 60, ry: 25, traco: 2 })
  const t = marcas.formaDaMarca(mk('texto', 10, 20, 10, 20, 'folga'), 1000, 400) as { tipo: string; x: number; y: number; texto: string; tamanho: number }
  assert.deepEqual([t.tipo, t.x, t.y, t.texto, t.tamanho], ['texto', 100, 80, 'folga', 45])
})
caso('marcas: coordenadas fora da imagem são limitadas', () => {
  const m = marcas.limitarMarca(mk('texto', -5, 120, 101, 50, 'x'.repeat(60)))
  assert.deepEqual([m.x1, m.y1, m.x2, m.y2, m.texto?.length], [0, 100, 100, 50, 40])
})

console.log(`${ok} casos ok${process.exitCode ? ' (com falhas)' : ''}`)
