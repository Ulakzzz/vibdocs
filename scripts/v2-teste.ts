// Testes das funções puras da v2 (lote 1). Uso: npx tsx scripts/v2-teste.ts
import assert from 'node:assert/strict'
import * as rel from '../src/lib/relatorio'
import * as gut from '../src/lib/gut'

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

caso('textoGut: formato da linha do GUT no relatório', () => {
  const base = { equipamento: '', dataMedicao: '', reincidenteDesde: '', notasPR: '', eixos: [], imagens: [] }
  assert.equal(
    gut.textoGut({ ...base, gut: { modo: 'Desalinhamento', g: 3, u: 4, t: 5, criticidade: 'P' } }),
    'GUT (Desalinhamento) (G:3) x (U:4) x (T:5) = 60',
  )
  assert.equal(gut.textoGut({ ...base, gut: { modo: '', g: 3, u: 4, t: 5, criticidade: 'A' } }), undefined)
  assert.equal(gut.textoGut(base), undefined)
})

console.log(`${ok} casos ok${process.exitCode ? ' (com falhas)' : ''}`)
