// Clientes, contratos e unidades (usinas, fábricas, minas…). O VibDocs não é só da Vallourec: cada empresa
// atendida é um cliente com as suas unidades, e cada unidade tem as próprias regras (código do relatório,
// cidade, como a TAG vira área e setor, nomes do farol…). Tudo fica em VibDocs/config/clientes.json e é
// editado em Cadastros → Clientes e unidades. Sem o arquivo, vale o contrato Vallourec como sempre foi.
import { lerConfig, useConfig } from './config'

export interface Unidade {
  /** nome da unidade = nome da pasta nas planilhas de controle, rascunhos e emitidos (ex.: Barreiro) */
  nome: string
  descricao?: string
  /** tem planilhas de controle (rotas mensais): aparece no início, no painel, na saúde e no portal.
   *  Sem rotas = só relatórios avulsos (ex.: Florestal). */
  rotas: boolean
  /** cidade no relatório */
  cidade?: string
  /** padrão do código do relatório; vazio = o do cliente. Marcadores: {SIGLA} {SETOR} {AAMM} {NN} */
  codigo?: string
  /** a sequência do mês conta por setor da TAG (ex.: Jeceaba: UTI/UPS/DWS) em vez de pela unidade */
  sequenciaPorSetor?: boolean
  /** a localização padrão da anomalia é a própria TAG (Local de instalação) em vez do nome da área */
  localizacaoPorTag?: boolean
  /** como o gráfico de execução chama o que se mede: ordens (padrão) ou posições */
  termoExecucao?: 'ordens' | 'posições'
  /** nome padrão do 3º nível do farol (padrão "Pré-Alerta"; ex.: "Monitoramento") */
  nomePre?: string
  /** rótulo da data na página da anomalia (padrão "Data da coleta") */
  rotuloData?: string
}

export interface Cliente {
  /** nome do cliente = contrato (vai no relatório e escolhe o modelo do Word modelo-relatorio-<Cliente>.docx) */
  nome: string
  /** padrão do código para as unidades sem padrão próprio */
  codigo?: string
  /** prefixos de TAG no formato PREFIXO-SETOR-ÁREA-… (ex.: VS01, VM52). As demais TAGs: ÁREA-… */
  prefixosTag?: string[]
  unidades: Unidade[]
}

export interface CadastroClientes {
  versao: 1
  clientes: Cliente[]
}

export const CODIGO_GERAL = '{SIGLA}-{AAMM}{NN}'

/** O contrato de sempre: Vallourec, com as regras que o VibDocs seguia antes de haver cadastro. */
export const CLIENTES_PADRAO: CadastroClientes = {
  versao: 1,
  clientes: [
    {
      nome: 'Vallourec',
      codigo: '{SIGLA}-446V{AAMM}{NN}',
      prefixosTag: ['VS01', 'VM52'],
      unidades: [
        { nome: 'Barreiro', descricao: 'Laminação, aciaria e utilidades. Código SIGLA-446V.', rotas: true, cidade: 'Belo Horizonte' },
        {
          nome: 'Jeceaba',
          descricao: 'Rotas por TAG e posições. Código por área (ex.: UPS).',
          rotas: true,
          cidade: 'Jeceaba',
          codigo: '{SETOR}{AAMM}{NN}',
          sequenciaPorSetor: true,
          localizacaoPorTag: true,
          termoExecucao: 'posições',
        },
        {
          nome: 'Mineração',
          descricao: 'Áreas identificadas só pela sigla. Código VMN-446M.',
          rotas: true,
          cidade: 'Brumadinho',
          codigo: 'VMN-446M{AAMM}{NN}',
          nomePre: 'Monitoramento',
          rotuloData: 'Data',
        },
        { nome: 'Florestal', rotas: false },
      ],
    },
  ],
}

const texto = (x: unknown) => (typeof x === 'string' ? x.trim() : '')

/** Confere o que veio do arquivo: nomes vazios ou repetidos saem, campos inválidos voltam ao padrão. */
export function limparCadastro(c: unknown): CadastroClientes | undefined {
  const lista = (c as CadastroClientes | undefined)?.clientes
  if (!Array.isArray(lista)) return undefined
  const vistos = new Set<string>()
  const clientes: Cliente[] = []
  for (const cl of lista) {
    const nome = texto(cl?.nome)
    if (!nome || clientes.some((x) => x.nome === nome)) continue
    const unidades: Unidade[] = []
    for (const u of Array.isArray(cl.unidades) ? cl.unidades : []) {
      const n = texto(u?.nome)
      if (!n || vistos.has(n.toLowerCase()) || /[\\/:*?"<>|]/.test(n) || /^\.+$|\.$/.test(n)) continue // vira nome de pasta (OneDrive não aceita "." no fim)
      vistos.add(n.toLowerCase())
      unidades.push({
        nome: n,
        descricao: texto(u.descricao) || undefined,
        rotas: u.rotas !== false,
        cidade: texto(u.cidade) || undefined,
        codigo: texto(u.codigo) || undefined,
        sequenciaPorSetor: !!u.sequenciaPorSetor || undefined,
        localizacaoPorTag: !!u.localizacaoPorTag || undefined,
        termoExecucao: u.termoExecucao === 'posições' ? 'posições' : undefined,
        nomePre: texto(u.nomePre) || undefined,
        rotuloData: texto(u.rotuloData) || undefined,
      })
    }
    const prefixos = (Array.isArray(cl.prefixosTag) ? cl.prefixosTag : []).map((p) => texto(p).toUpperCase()).filter(Boolean)
    clientes.push({ nome, codigo: texto(cl.codigo) || undefined, prefixosTag: prefixos.length ? prefixos : undefined, unidades })
  }
  return clientes.some((c) => c.unidades.length) ? { versao: 1, clientes } : undefined
}

let ultimoBruto: unknown
let ultimoLimpo: CadastroClientes = CLIENTES_PADRAO
/** Cadastro em vigor: o da pasta (Cadastros) ou o padrão Vallourec. */
export function cadastroClientes(): CadastroClientes {
  const bruto = lerConfig<CadastroClientes>('clientes')
  if (bruto !== ultimoBruto) {
    ultimoBruto = bruto
    ultimoLimpo = limparCadastro(bruto) ?? CLIENTES_PADRAO
  }
  return ultimoLimpo
}
/** Hook: o cadastro em vigor, re-renderizando quando ele muda. */
export function useClientes(): CadastroClientes {
  useConfig('clientes')
  return cadastroClientes()
}

export type UnidadeDoCliente = Unidade & { cliente: string }
export const todasUnidades = (cad = cadastroClientes()): UnidadeDoCliente[] =>
  cad.clientes.flatMap((c) => c.unidades.map((u) => ({ ...u, cliente: c.nome })))
/** Unidades com rotas mensais (cartões do início, painel, saúde, portal). */
export const unidadesComRotas = (cad = cadastroClientes()) => todasUnidades(cad).filter((u) => u.rotas).map((u) => u.nome)
/** Todas as unidades (relatórios avulsos, contas). */
export const nomesUnidades = (cad = cadastroClientes()) => todasUnidades(cad).map((u) => u.nome)
export const unidadeDe = (nome: string, cad = cadastroClientes()) => todasUnidades(cad).find((u) => u.nome === nome)
/** Cliente (contrato) da unidade; unidade fora do cadastro = primeiro cliente. */
export const clienteDe = (nome: string, cad = cadastroClientes()) => unidadeDe(nome, cad)?.cliente ?? cad.clientes[0]?.nome ?? 'Vallourec'
/** Prefixos de TAG com setor (PREFIXO-SETOR-ÁREA-…) de todos os clientes. */
export const prefixosTag = (cad = cadastroClientes()) => [...new Set(cad.clientes.flatMap((c) => c.prefixosTag ?? []))]
/** Padrão do código: o da unidade, senão o do cliente, senão o geral. */
export const padraoCodigo = (nome: string, cad = cadastroClientes()) => {
  const u = unidadeDe(nome, cad)
  return u?.codigo || cad.clientes.find((c) => c.nome === (u?.cliente ?? clienteDe(nome, cad)))?.codigo || CODIGO_GERAL
}
/** Contrato que vale para as regras: o informado, se for um cliente cadastrado; senão o cliente da unidade. */
export const contratoDe = (usina: string, contrato?: string, cad = cadastroClientes()) =>
  contrato && cad.clientes.some((c) => c.nome === contrato) ? contrato : clienteDe(usina, cad)
