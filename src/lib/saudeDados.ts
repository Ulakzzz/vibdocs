// Carrega o que a saúde dos ativos e o portal do cliente precisam de uma usina: condição de vibração de cada mês
// (planilhas de controle), resultados das outras técnicas (VibDocs/saude) e a lista de equipamentos com nome e área.
import { lerXlsxVibracao, listarPlanilhas, siglaArea, type Usina } from './controle'
import { cadastroAtual } from './cadastro'
import { carregarHistoricoPasta } from './historico'
import { lerRegistro, saudeDoMes, indiceUsina, vibracaoNoMes, type CriteriosSaude, type EquipSaude, type RegistroSaude } from './saude'

export interface EquipBase {
  tag: string
  nome: string
  area: string
}
export interface DadosSaude {
  usina: string
  meses: string[] // até 6, do mais antigo ao mais novo
  todos: string[] // todos os meses com planilha
  equipamentos: EquipBase[]
  registros: Record<string, RegistroSaude>
  vibracao: Record<string, Record<string, string>> // TAG → mês → condição
}
export interface SaudeUsina extends DadosSaude {
  porMes: Record<string, EquipSaude[]>
  indicePorMes: Record<string, number | undefined>
}

const bonito = (d: string) => d.replace(/^VIB_/i, '').replace(/_/g, ' ').trim()

export async function lerDadosSaude(raiz: FileSystemDirectoryHandle, usina: string): Promise<DadosSaude> {
  const { historico, meses: todos } = await carregarHistoricoPasta(raiz, usina as Usina)
  const meses = todos.slice(-6)
  // equipamentos e nomes: a planilha mais recente (o cadastro pode dar um nome melhor)
  const planilhas = await listarPlanilhas(raiz, usina as Usina)
  const ultima = planilhas.at(-1)
  const linhas = ultima ? lerXlsxVibracao(await (await ultima.arquivo.getFile()).arrayBuffer(), ultima.arquivo.name) : []
  const cad = cadastroAtual()
  const equipamentos: EquipBase[] = linhas.map((l) => ({ tag: l.local, nome: cad[l.local]?.nome || bonito(l.descricao) || l.local, area: l.area || siglaArea(l.local) }))
  const registros: Record<string, RegistroSaude> = {}
  for (const m of meses) registros[m] = await lerRegistro(raiz, usina, m)
  return { usina, meses, todos, equipamentos, registros, vibracao: historico }
}

/** Índices de cada mês com os critérios atuais (mudar peso ou tipo recalcula sem reler a pasta). */
export function calcularSaude(d: DadosSaude, criterios: CriteriosSaude): SaudeUsina {
  const porMes: Record<string, EquipSaude[]> = {}
  const indicePorMes: Record<string, number | undefined> = {}
  d.meses.forEach((m, k) => {
    const anteriores = d.meses.slice(Math.max(0, k - 3), k).reverse().map((x) => d.registros[x])
    const l = saudeDoMes({ equipamentos: d.equipamentos, vibracao: vibracaoNoMes(d.vibracao, m, d.todos), registro: d.registros[m] ?? {}, anteriores, criterios })
    porMes[m] = l
    indicePorMes[m] = indiceUsina(l)
  })
  return { ...d, porMes, indicePorMes }
}
