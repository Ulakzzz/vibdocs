// O que entra no relatório: cada parte pode ser ligada ou desligada (padrão: tudo ligado; o resumo segue o antigo
// "incluirResumo" dos rascunhos de antes da v2).
import type { Anomalia, ImagemRef, Relatorio, Slot } from './relatorio'

export type IdSecao =
  | 'capa'
  | 'resumo'
  | 'definicao'
  | 'quadro'
  | 'execucao'
  | 'anomaliasInd'
  | 'tiposFalha'
  | 'equipUtilizados'
  | 'equipe'
  | 'anomalias'
  | 'gut'
  | 'tendencia'
  | 'espectro'
  | 'foto'
  | 'observacoes'

export const SECOES: { id: IdSecao; nome: string; grupo: 'Relatório' | 'Página da anomalia' }[] = [
  { id: 'capa', nome: 'Capa', grupo: 'Relatório' },
  { id: 'resumo', nome: 'Resumo', grupo: 'Relatório' },
  { id: 'definicao', nome: 'Definição da atividade', grupo: 'Relatório' },
  { id: 'quadro', nome: 'Quadro de condições (legenda e tabela)', grupo: 'Relatório' },
  { id: 'execucao', nome: 'Indicadores de execução', grupo: 'Relatório' },
  { id: 'anomaliasInd', nome: 'Indicadores de anomalia e reincidência', grupo: 'Relatório' },
  { id: 'tiposFalha', nome: 'Tipos de falha', grupo: 'Relatório' },
  { id: 'equipUtilizados', nome: 'Equipamentos utilizados', grupo: 'Relatório' },
  { id: 'equipe', nome: 'Equipe técnica', grupo: 'Relatório' },
  { id: 'anomalias', nome: 'Páginas de anomalia', grupo: 'Relatório' },
  { id: 'gut', nome: 'Linha do GUT', grupo: 'Página da anomalia' },
  { id: 'tendencia', nome: 'Gráficos de tendência', grupo: 'Página da anomalia' },
  { id: 'espectro', nome: 'Espectro / envelope', grupo: 'Página da anomalia' },
  { id: 'foto', nome: 'Foto', grupo: 'Página da anomalia' },
  { id: 'observacoes', nome: 'Observações adicionais', grupo: 'Página da anomalia' },
]

type Opcoes = Pick<Relatorio, 'secoes' | 'incluirResumo' | 'incluirIndicadores'>

export function secaoLigada(r: Opcoes, id: IdSecao): boolean {
  const v = r.secoes?.[id]
  if (v !== undefined) return v
  if (id === 'resumo' || id === 'definicao') return !!r.incluirResumo
  if (id === 'execucao' || id === 'anomaliasInd' || id === 'tiposFalha') return r.incluirIndicadores !== false
  return true
}

export interface Numeracao {
  quadro?: number
  execucao?: number
  anomaliasInd?: number
  dados?: number
  anomalias?: number
}

/** Número de cada título principal, contando só o que está ligado. */
export function numeracao(r: Opcoes): Numeracao {
  const out: Numeracao = {}
  let n = 0
  if (secaoLigada(r, 'quadro')) out.quadro = ++n
  if (secaoLigada(r, 'execucao')) out.execucao = ++n
  if (secaoLigada(r, 'anomaliasInd')) out.anomaliasInd = ++n
  if (secaoLigada(r, 'equipUtilizados') || secaoLigada(r, 'equipe')) out.dados = ++n
  if (secaoLigada(r, 'anomalias')) out.anomalias = ++n
  return out
}

const SLOT_SECAO: Record<Slot, IdSecao> = { tendencia: 'tendencia', espectro: 'espectro', foto: 'foto' }

export const imagensVisiveis = (r: Opcoes, a: Anomalia): ImagemRef[] =>
  a.imagens.filter((i) => secaoLigada(r, SLOT_SECAO[i.slot]))
