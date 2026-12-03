// Testes das funções puras da v5 (histórico fictício da demonstração). Uso: npx tsx scripts/v5-teste.ts
import assert from 'node:assert/strict'
import { filtrarHistorico, historicoDemo } from '../src/lib/historicoDemo'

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
const regs = historicoDemo('2026-12-03')
caso('histórico: nada depois de hoje, nada antes de 2022, sempre igual', () => {
  assert.ok(regs.length > 500)
  assert.ok(regs.every((r) => r.data <= '2026-12-03' && r.data >= '2022-01-01'))
  assert.deepEqual(historicoDemo('2026-12-03').slice(0, 5), regs.slice(0, 5))
  assert.ok(regs.every((r, i) => i === 0 || regs[i - 1].data >= r.data), 'mais recente primeiro')
})
caso('histórico: as quatro técnicas e as quatro unidades', () => {
  assert.deepEqual([...new Set(regs.map((r) => r.tecnica))].sort(), ['oleo', 'termografia', 'ultrassom', 'vibracao'])
  assert.deepEqual([...new Set(regs.map((r) => r.unidade))].sort(), ['Barreiro', 'Fábrica Sul', 'Jeceaba', 'Mineração'])
})
caso('histórico: código do relatório pela técnica e normal sem recomendação de ação', () => {
  assert.ok(regs.filter((r) => r.tecnica === 'termografia').every((r) => /-446T\d{6} /.test(r.relatorio)))
  assert.ok(regs.filter((r) => r.cond === 1).every((r) => r.situacao === 'Corrigida' && !r.reincidente))
})
caso('filtro: palavras sem acento em qualquer ordem, unidade, ano, técnica', () => {
  const f = filtrarHistorico(regs, { texto: 'compressor aciaria' })
  assert.ok(f.length > 0 && f.every((r) => /compressor/i.test(r.equipamento) && r.area === 'Aciaria'))
  assert.ok(filtrarHistorico(regs, { texto: 'bomba captacao' }).length > 0)
  const g = filtrarHistorico(regs, { unidade: 'Jeceaba', ano: '2024', tecnica: 'oleo', soAnomalias: true })
  assert.ok(g.every((r) => r.unidade === 'Jeceaba' && r.data.startsWith('2024') && r.tecnica === 'oleo' && r.cond > 1))
  assert.equal(filtrarHistorico(regs, { texto: 'zzz-nao-existe' }).length, 0)
})
console.log(`${ok} casos ok`)
