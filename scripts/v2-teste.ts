// Testes das funções puras da v2 (lote 1). Uso: npx tsx scripts/v2-teste.ts
import assert from 'node:assert/strict'
import * as rel from '../src/lib/relatorio'
import * as gut from '../src/lib/gut'
import * as herdar from '../src/lib/herdar'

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

console.log(`${ok} casos ok${process.exitCode ? ' (com falhas)' : ''}`)
