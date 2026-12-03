// Peças visuais da saúde dos ativos (medidor, selo da faixa, condição por técnica, evolução mensal).
import { mesCurto } from '../lib/historico'
import { NOME_COND, NOME_FAIXA, faixa, type Cond, type Faixa, type Faixas } from '../lib/saude'
import { CONDICOES } from '../lib/condicao'

export const COR_FAIXA: Record<Faixa, string> = { bom: '#16a34a', atencao: '#d97706', critico: '#dc2626' }
// arredonda para baixo: 84,6 aparece 84 (Atenção), nunca 85 com o selo de Atenção ao lado
const fmt = (v?: number) => (v === undefined ? '—' : String(Math.floor(v)))

/** Medidor semicircular do índice (0–100). */
export function Medidor(p: { indice?: number; faixas: Faixas; tamanho?: number; rotulo?: string }) {
  const t = p.tamanho ?? 180
  const f = p.indice === undefined ? undefined : faixa(p.indice, p.faixas)
  const cor = f ? COR_FAIXA[f] : '#9ca3af'
  const r = 80
  const comp = Math.PI * r
  const v = Math.max(0, Math.min(100, p.indice ?? 0))
  return (
    <div className="medidor-saude inline-flex flex-col items-center" role="img" aria-label={`${p.rotulo ?? 'Índice de saúde'}: ${fmt(p.indice)} de 100${f ? `, ${NOME_FAIXA[f]}` : ''}`} data-indice={p.indice ?? ''} data-faixa={f ?? ''}>
      <svg width={t} height={t * 0.6} viewBox="0 0 200 120" aria-hidden>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="currentColor" strokeOpacity={0.12} strokeWidth={16} strokeLinecap="round" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke={cor}
          strokeWidth={16}
          strokeLinecap="round"
          strokeDasharray={`${(v / 100) * comp} ${comp}`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
        />
        <text x="100" y="92" textAnchor="middle" fontSize="40" fontWeight="700" fill="currentColor" className="tabular-nums">
          {fmt(p.indice)}
        </text>
      </svg>
      {f ? <SeloFaixa f={f} /> : <span className="text-xs text-cinza">sem medição</span>}
    </div>
  )
}

export function SeloFaixa({ f }: { f: Faixa }) {
  return (
    <span className="selo-faixa inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold" style={{ background: `${COR_FAIXA[f]}1f`, color: COR_FAIXA[f] }}>
      <span className="h-2 w-2 rounded-full" style={{ background: COR_FAIXA[f] }} aria-hidden />
      {NOME_FAIXA[f]}
    </span>
  )
}

/** Quadradinho da condição de uma técnica (mesmas cores da escala do relatório). */
export function ChipCond({ c, titulo }: { c?: Cond; titulo?: string }) {
  if (!c) return <span className="chip-cond text-cinza" title={titulo ?? 'sem medição'}>—</span>
  return (
    <span
      className="chip-cond inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1 text-xs font-bold tabular-nums"
      style={{ background: CONDICOES[String(c)].cor, color: CONDICOES[String(c)].texto }}
      title={titulo ?? NOME_COND[c]}
      data-cond={c}
    >
      {c}
    </span>
  )
}

/** Barras do índice da usina nos últimos meses. */
export function Evolucao(p: { meses: string[]; valores: Record<string, number | undefined>; faixas: Faixas; destaque?: string; altura?: string }) {
  return (
    <div
      className={`evolucao-saude flex items-end gap-2 ${p.altura ?? 'h-32'}`}
      role="img"
      aria-label={`Índice por mês: ${p.meses.map((m) => `${mesCurto(m)} ${fmt(p.valores[m])}`).join(', ')}`}
    >
      {p.meses.map((m) => {
        const v = p.valores[m]
        const cor = v === undefined ? '#d1d5db' : COR_FAIXA[faixa(v, p.faixas)]
        return (
          <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="text-[11px] tabular-nums">{fmt(v)}</span>
            <div
              data-valor={v ?? ''}
              className="w-full rounded-t-[6px]"
              style={{ height: `${Math.max(2, v ?? 0)}%`, background: cor, opacity: p.destaque && p.destaque !== m ? 0.55 : 1 }}
            />
            <span className="text-[11px] text-cinza">{mesCurto(m)}</span>
          </div>
        )
      })}
    </div>
  )
}

export const fmtIndice = fmt
