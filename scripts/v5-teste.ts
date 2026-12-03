// Testes das funções puras da v5 (histórico fictício da demonstração). Uso: npx tsx scripts/v5-teste.ts
import assert from 'node:assert/strict'
import { filtrarHistorico, historicoDemo } from '../src/lib/historicoDemo'
import { gerarBancoDemo } from '../src/lib/omnitrend/bancoDemo'
import { leitorJson } from '../src/lib/omnitrend/leitorJson'
import { BancoOmnitrend } from '../src/lib/omnitrend/ler'
import { tipoDoBanco } from '../src/lib/omnitrend/cliente'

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
const meses = Array.from({ length: 12 }, (_, k) => `${k < 1 ? 2025 : 2026}-${String(k < 1 ? 12 : k).padStart(2, '0')}`)
const g = gerarBancoDemo(
  { sigla: 'ACI', titulo: 'Aciaria' },
  [
    { tag: 'DEMO-ACI-010', nome: 'MOTOR EXAUSTOR 1', condicoes: [...Array(6).fill('1'), '1', '1', '2', '3', '3', '4'] },
    { tag: 'DEMO-ACI-020', nome: 'BOMBA 1', condicoes: [...Array(6).fill('1'), '8', '8', '1', '1', '1', 'R'] },
  ],
  meses,
  '2026-11-30',
)
const banco = new BancoOmnitrend(leitorJson(g.arquivo) as never)
caso('banco fictício: lido pelo mesmo código do banco real', () => {
  const { resumo } = banco
  assert.equal(g.maquinas.length, 2)
  assert.deepEqual(g.maquinas[0].caminho, ['Aciaria', 'MOTOR EXAUSTOR 1'])
  assert.equal(resumo.nos.find((n) => n.id === g.maquinas[0].no)?.tipo, 1)
  const globais = resumo.tarefas.filter((t) => t.tipo === 'global')
  assert.equal(globais.length, 6) // 2 máquinas × 3 pontos
  assert.ok(globais.every((t) => t.unidade === 'mm/s' && t.limites?.alarme === 7.1 && t.limites?.alerta === 4.5 && t.limites?.pre === 2.8))
  assert.equal(resumo.tarefas.filter((t) => t.tipo === 'espectro').length, 4) // 1H e 2H
  assert.ok(resumo.cinematica[resumo.componentes[0].id].some((m) => /BPFO/.test(m.nome)))
})
caso('banco fictício: tendência acompanha a condição da planilha', () => {
  const t1h = banco.resumo.tarefas.find((t) => t.tipo === 'global' && banco.resumo.nos.find((n) => n.id === t.ponto)?.nome === '1H')!
  const s = banco.serie(t1h.id)
  assert.equal(s.length, 24)
  assert.ok(s[0].v < 2.8, `início normal (${s[0].v})`)
  assert.ok(s.at(-1)!.v > 7.1, `fim em alarme (${s.at(-1)!.v})`)
  const bomba = banco.resumo.tarefas.filter((t) => t.tipo === 'global').at(-1)!
  assert.equal(banco.serie(bomba.id).length, 18, 'reserva e reprogramado: sem coleta (9 meses com coleta × 2)')
  const esp = banco.espectros(banco.resumo.tarefas.find((t) => t.tipo === 'espectro')!.id)
  assert.ok(esp.length >= 2 && esp[0].valores.length === 1600 && esp[0].passo === 0.5)
  const i1x = Math.round(1780 / 60 / 0.5)
  assert.ok(esp[0].valores[i1x] > esp[0].valores[i1x + 20] * 5, 'pico em 1X')
})
caso('banco fictício conta como principal; modelos reais pequenos continuam modelo', () => {
  assert.equal(tipoDoBanco('Barreiro/ACI/ACI (DEMO).mdb', 300000), 'principal')
  assert.equal(tipoDoBanco('Barreiro/ACI/ACI.mdb', 300000), 'modelo')
})
console.log(`${ok} casos ok`)
