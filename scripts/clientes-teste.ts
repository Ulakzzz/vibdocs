// Testes do cadastro de clientes e unidades (multiempresa). Uso: npx tsx scripts/clientes-teste.ts
import assert from 'node:assert/strict'
import * as c from '../src/lib/clientes'
import { cidadePadrao, gerarCodigo, rotulosUsina, setorDaTag } from '../src/lib/relatorio'
import { siglaArea } from '../src/lib/controle'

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

caso('padrão Vallourec: códigos de sempre', () => {
  assert.equal(gerarCodigo('Barreiro', 'ACI', '2026-11', 1), 'ACI-446V261101')
  assert.equal(gerarCodigo('Mineração', 'BRT', '2026-11', 3), 'VMN-446M261103')
  assert.equal(gerarCodigo('Jeceaba', 'AJU', '2026-11', 2, 'DWS'), 'DWS261102')
  assert.equal(gerarCodigo('Florestal', 'FLO', '2026-11', 1), 'FLO-446V261101')
})
caso('padrão Vallourec: cidade, farol, TAG', () => {
  assert.equal(cidadePadrao('Mineração'), 'Brumadinho')
  assert.equal(cidadePadrao('Barreiro'), 'Belo Horizonte')
  assert.equal(rotulosUsina('Mineração').severidades[2], 'Monitoramento')
  assert.equal(rotulosUsina('Mineração').data, 'Data')
  assert.equal(rotulosUsina('Barreiro').severidades[2], 'Pré-Alerta')
  assert.equal(siglaArea('VS01-DWS-LAQ-120'), 'LAQ')
  assert.equal(siglaArea('7501-RKL-001'), 'RKL')
  assert.equal(setorDaTag('VS01-DWS-AJU-180'), 'DWS')
  assert.equal(setorDaTag('7501-RKL-001'), '')
})
caso('listas do padrão', () => {
  assert.deepEqual(c.unidadesComRotas(), ['Barreiro', 'Jeceaba', 'Mineração'])
  assert.deepEqual(c.nomesUnidades(), ['Barreiro', 'Jeceaba', 'Mineração', 'Florestal'])
  assert.equal(c.clienteDe('Jeceaba'), 'Vallourec')
  assert.equal(c.clienteDe('Desconhecida'), 'Vallourec')
})
const outro = c.limparCadastro({
  clientes: [
    ...c.CLIENTES_PADRAO.clientes,
    { nome: ' Cliente Exemplo S.A. ', codigo: 'CEX-{SIGLA}-{AAMM}{NN}', unidades: [{ nome: 'Fábrica Sul', cidade: 'Curitiba' }, { nome: 'Barreiro' }, { nome: 'a/b' }, { nome: '' }] },
    { nome: 'Cliente Exemplo S.A.', unidades: [{ nome: 'Duplicado' }] },
    { nome: 'Sem unidades', unidades: [] },
  ],
})!
caso('limparCadastro: nomes aparados, repetidos e inválidos fora', () => {
  assert.deepEqual(outro.clientes.map((x) => x.nome), ['Vallourec', 'Cliente Exemplo S.A.', 'Sem unidades'])
  assert.deepEqual(outro.clientes[1].unidades.map((u) => u.nome), ['Fábrica Sul']) // Barreiro já é da Vallourec; "a/b" não vira pasta
  assert.equal(outro.clientes[1].unidades[0].rotas, true)
  assert.equal(c.limparCadastro({ clientes: [] }), undefined)
  assert.equal(c.limparCadastro(null), undefined)
  assert.equal(c.limparCadastro({ clientes: [{ nome: 'X', unidades: 'nada' }] }), undefined)
})
caso('segundo cliente: código, cliente e cidade da unidade', () => {
  assert.equal(c.padraoCodigo('Fábrica Sul', outro), 'CEX-{SIGLA}-{AAMM}{NN}')
  assert.equal(c.clienteDe('Fábrica Sul', outro), 'Cliente Exemplo S.A.')
  assert.equal(c.padraoCodigo('Mineração', outro), 'VMN-446M{AAMM}{NN}')
  assert.equal(c.unidadeDe('Fábrica Sul', outro)?.cidade, 'Curitiba')
  assert.deepEqual(c.unidadesComRotas(outro), ['Barreiro', 'Jeceaba', 'Mineração', 'Fábrica Sul'])
  assert.equal(c.padraoCodigo('Nada', { versao: 1, clientes: [{ nome: 'Y', unidades: [{ nome: 'Z', rotas: true }] }] }), c.CODIGO_GERAL)
})

caso('contrato digitado fora do cadastro não muda o código (vale o cliente da unidade)', () => {
  assert.equal(gerarCodigo('Barreiro', 'LAA', '2026-11', 1, '', 'Vallourec Tubos'), 'LAA-446V261101')
  assert.equal(gerarCodigo('Jeceaba', 'AJU', '2026-11', 2, 'DWS', 'qualquer coisa'), 'DWS261102')
  assert.equal(cidadePadrao('Mineração', 'X'), 'Brumadinho')
})
caso('nomes de unidade que não viram pasta ficam de fora', () => {
  const r = c.limparCadastro({ clientes: [{ nome: 'C', unidades: [{ nome: '.' }, { nome: '..' }, { nome: 'Fim.' }, { nome: 'Fim ' }, { nome: 'Boa' }] }] })!
  assert.deepEqual(r.clientes[0].unidades.map((u) => u.nome), ['Fim', 'Boa']) // "Fim " é aparado e vale
})
console.log(`${ok} casos ok`)
