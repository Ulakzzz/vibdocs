// Testes das funções puras da v2 (lote 1). Uso: npx tsx scripts/v2-teste.ts
import assert from 'node:assert/strict'
import * as rel from '../src/lib/relatorio'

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

console.log(`${ok} casos ok${process.exitCode ? ' (com falhas)' : ''}`)
