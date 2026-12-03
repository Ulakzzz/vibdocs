// Testes das funções puras da v4 (saúde dos ativos). Uso: npx tsx scripts/v4-teste.ts
import assert from 'node:assert/strict'
import * as s from '../src/lib/saude'
import * as usuarios from '../src/lib/usuarios'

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
const tipo = (id: string) => s.CRITERIOS_PADRAO.tipos.find((t) => t.id === id)!

caso('nota por condição', () => {
  assert.deepEqual(s.NOTA_CONDICAO, { 1: 100, 2: 70, 3: 40, 4: 10 })
})
caso('condicao: só 1 a 4 contam', () => {
  assert.equal(s.condicao('3'), 3)
  assert.equal(s.condicao(' 1 '), 1)
  assert.equal(s.condicao(4), 4)
  for (const x of ['9', '13', 'X', 'R', '', undefined, null, '10', 0, 5]) assert.equal(s.condicao(x), undefined, String(x))
})
caso('índice do equipamento: média ponderada pelo tipo', () => {
  // bomba: vib 45, ter 15, óleo 20, US 20
  const r = s.indiceEquipamento({ vibracao: 3, termografia: 1, oleo: 2, ultrassom: 1 }, tipo('bomba'))
  assert.equal(r.indice, (45 * 40 + 15 * 100 + 20 * 70 + 20 * 100) / 100)
  assert.deepEqual(r.usadas, ['vibracao', 'termografia', 'oleo', 'ultrassom'])
})
caso('técnica sem medição sai e os pesos se redistribuem', () => {
  const r = s.indiceEquipamento({ vibracao: 4, termografia: 1 }, tipo('bomba'))
  assert.equal(r.indice, Math.round(((45 * 10 + 15 * 100) / 60) * 10) / 10)
})
caso('técnica com peso 0 no tipo é ignorada', () => {
  // peneira não usa elétrica
  const r = s.indiceEquipamento({ vibracao: 1, eletrica: 4 }, tipo('peneira'))
  assert.equal(r.indice, 100)
  assert.deepEqual(r.usadas, ['vibracao'])
})
caso('sem medição nenhuma: sem índice', () => {
  assert.equal(s.indiceEquipamento({}, tipo('motor')).indice, undefined)
  assert.equal(s.indiceEquipamento({ eletrica: 2 }, tipo('peneira')).indice, undefined)
})
caso('sem tipo: pesos iguais', () => {
  assert.equal(s.indiceEquipamento({ vibracao: 1, oleo: 3 }).indice, 70)
})
caso('faixas: 85 e 60', () => {
  assert.equal(s.faixa(85), 'bom')
  assert.equal(s.faixa(84.9), 'atencao')
  assert.equal(s.faixa(60), 'atencao')
  assert.equal(s.faixa(59.9), 'critico')
  assert.equal(s.faixa(70, { bom: 90, atencao: 75 }), 'critico')
})
caso('índice da usina ponderado pela criticidade', () => {
  const i = s.indiceUsina([
    { indice: 100, criticidade: 'P' },
    { indice: 40, criticidade: 'C' },
    { indice: undefined, criticidade: 'P' },
    { indice: 70 },
  ])
  assert.equal(i, Math.round(((1.2 * 100 + 0.8 * 40 + 1 * 70) / 3) * 10) / 10)
  assert.equal(s.indiceUsina([]), undefined)
})
caso('tipo pelo nome', () => {
  assert.equal(s.tipoPorNome('VIB_BOMBA DE POLPA 2'), 'bomba')
  assert.equal(s.tipoPorNome('Redutor do moinho'), 'redutor')
  assert.equal(s.tipoPorNome('EXAUSTOR PRINCIPAL'), 'ventilador')
  assert.equal(s.tipoPorNome('TC-02 transportador'), 'transportador')
  assert.equal(s.tipoPorNome('Moinho de bolas'), 'moinho')
  assert.equal(s.tipoPorNome('Motor do britador'), 'motor')
  assert.equal(s.tipoPorNome('ESTRUTURA'), 'outro')
  assert.equal(s.tipoPorNome('ESTACAO'), 'outro')
  assert.equal(s.tipoPorNome('MOTOR EXAUSTOR 1'), 'motor') // começa com motor: é o motor
  assert.equal(s.tipoPorNome('VIB_MOTOR_BOMBA_POLPA'), 'motor')
  assert.equal(s.tipoPorNome('BOMBA COM MOTOR'), 'bomba') // "TC" no meio de palavra não é transportador
})
caso('saudeDoMes: vibração da planilha + outras técnicas + última medição anterior', () => {
  const l = s.saudeDoMes({
    equipamentos: [
      { tag: 'T1', nome: 'BOMBA 1' },
      { tag: 'T2', nome: 'MOTOR 2' },
      { tag: 'T3', nome: 'ESTRUTURA' },
    ],
    vibracao: { T1: '3', T2: '9', T3: undefined },
    registro: { T1: { termografia: { cond: 1 } } },
    anteriores: [{ T1: { oleo: { cond: 2 }, termografia: { cond: 4 } } }, { T2: { eletrica: { cond: 4 } } }],
    criterios: s.criteriosCompletos({ equipamentos: { T2: { criticidade: 'P' } } }),
  })
  assert.equal(l[0].tipo.id, 'bomba')
  assert.deepEqual(l[0].medidas, { vibracao: 3, termografia: 1, oleo: 2 }) // termografia do mês vence a anterior
  assert.equal(l[0].indice, 58.8) // (45·40 + 15·100 + 20·70) / 80
  assert.equal(l[0].faixa, 'critico')
  assert.equal(l[1].criticidade, 'P')
  assert.deepEqual(l[1].medidas, { eletrica: 4 }) // 9 = sem produção, não conta
  assert.equal(l[1].faixa, 'critico')
  assert.equal(l[2].indice, undefined)
  assert.equal(l[2].faixa, undefined)
})
caso('saudeDoMes: tipo do cadastro vence o nome; registro estranho não quebra', () => {
  const l = s.saudeDoMes({
    equipamentos: [{ tag: 'T1', nome: 'BOMBA 1' }],
    vibracao: { T1: '1' },
    registro: { T1: { oleo: { cond: 9 as never } } },
    criterios: s.criteriosCompletos({ equipamentos: { T1: { tipo: 'peneira' } } }),
  })
  assert.equal(l[0].tipo.id, 'peneira')
  assert.deepEqual(l[0].medidas, { vibracao: 1 })
})
caso('criteriosCompletos com arquivo parcial', () => {
  const c = s.criteriosCompletos({ faixas: { bom: 90 } as never })
  assert.equal(c.faixas.bom, 90)
  assert.equal(c.faixas.atencao, 60)
  assert.ok(c.tipos.length >= 8)
  assert.deepEqual(s.criteriosCompletos(undefined).equipamentos, {})
})
caso('vibracaoNoMes: usa a última medição até 3 meses antes', () => {
  const h = { A: { '2026-07': '2', '2026-09': '9' }, B: { '2026-03': '4' }, C: { '2026-10': '1', '2026-11': '3' } }
  const v = s.vibracaoNoMes(h, '2026-10', ['2026-03', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'])
  assert.equal(v.A, '2')
  assert.equal(v.B, undefined)
  assert.equal(v.C, '1')
})

caso('criteriosCompletos: faixas e pesos estragados não quebram a conta', () => {
  const c = s.criteriosCompletos({ faixas: { bom: null, atencao: Number.NaN } as never, tipos: [{ id: 'bomba', nome: 'B', pesos: { vibracao: '40' as never, oleo: -5 } }] })
  assert.deepEqual(c.faixas, { bom: 85, atencao: 60 })
  assert.deepEqual(c.tipos[0].pesos, { vibracao: 40, oleo: 0 })
  const inv = s.criteriosCompletos({ faixas: { bom: 50, atencao: 80 } })
  assert.deepEqual(inv.faixas, { bom: 80, atencao: 50 })
  assert.equal(s.indiceEquipamento({ vibracao: 1, oleo: 4 }, c.tipos[0]).indice, 100)
})
caso('saudeDoMes: condição inválida no arquivo de resultados é ignorada', () => {
  const l = s.saudeDoMes({ equipamentos: [{ tag: 'T', nome: 'BOMBA' }], vibracao: {}, registro: { T: { oleo: { cond: '3' as never }, termografia: { cond: 7 as never } } } })
  assert.deepEqual(l[0].medidas, { oleo: 3 })
})
caso('cliente sem usina marcada não vê nenhuma; outros papéis sem lista veem todas', () => {
  assert.deepEqual(usuarios.usinasPermitidas({ papel: 'cliente', usinas: [] }), [])
  assert.deepEqual(usuarios.usinasPermitidas({ papel: 'cliente' }), [])
  assert.deepEqual(usuarios.usinasPermitidas({ papel: 'cliente', usinas: ['Jeceaba'] }), ['Jeceaba'])
  assert.equal(usuarios.usinasPermitidas({ papel: 'tecnico', usinas: [] }), null)
  assert.equal(usuarios.podeEditar('cliente'), false)
})

console.log(`${ok} casos ok`)
