// Cadastros → Clientes e unidades: cada empresa atendida (contrato) com as suas unidades e regras.
// O nome da unidade é o nome da pasta (planilhas de controle, rascunhos, emitidos): renomear não move pastas.
import { useEffect, useState } from 'react'
import { salvarConfig } from '../lib/config'
import { CODIGO_GERAL, limparCadastro, useClientes, type CadastroClientes, type Cliente, type Unidade } from '../lib/clientes'
import { btn, btnMini, btnPri } from '../editor/campos'
import { avisar } from '../ui/Avisos'

const exemploCodigo = (padrao: string) =>
  padrao.replace('{SIGLA}', 'ABC').replace('{SETOR}', 'SET').replace('{AAMM}', '2611').replace('{NN}', '01')

export function TabClientes({ pode }: { pode: boolean }) {
  const salvo = useClientes()
  const [c, setC] = useState<CadastroClientes>(salvo)
  const [sujo, setSujo] = useState(false)
  // unidades já gravadas não mudam de nome (pastas, contas, nomes do farol e relatórios guardam o nome)
  const salvas = new Set(salvo.clientes.flatMap((x) => x.unidades.map((u) => u.nome)))
  useEffect(() => {
    if (!sujo) setC(salvo)
  }, [salvo, sujo])
  const mudar = (f: (x: CadastroClientes) => CadastroClientes) => {
    setC(f)
    setSujo(true)
  }
  const mudarCliente = (i: number, f: (x: Cliente) => Cliente) => mudar((x) => ({ ...x, clientes: x.clientes.map((cl, j) => (j === i ? f(cl) : cl)) }))
  const mudarUnidade = (i: number, k: number, d: Partial<Unidade>) =>
    mudarCliente(i, (cl) => ({ ...cl, unidades: cl.unidades.map((u, j) => (j === k ? { ...u, ...d } : u)) }))

  const salvar = async () => {
    const limpo = limparCadastro(c)
    if (!limpo) return avisar('Cadastre pelo menos um cliente com uma unidade.', 'erro')
    const antes = c.clientes.reduce((n, cl) => n + cl.unidades.length, 0)
    const depois = limpo.clientes.reduce((n, cl) => n + cl.unidades.length, 0)
    await salvarConfig('clientes', limpo)
    setSujo(false)
    setC(limpo)
    avisar(
      antes === depois ? 'Clientes e unidades salvos.' : `Salvo. ${antes - depois} unidade(s) sem nome, repetida(s) ou com caractere inválido ( \\ / : * ? " < > | ) ficaram de fora.`,
      antes === depois ? 'ok' : 'info',
    )
  }

  return (
    <fieldset disabled={!pode} className="space-y-4">
      <p className="text-sm text-cinza">
        Cada cliente (contrato) com as suas unidades. O nome da unidade é o nome da pasta das planilhas de controle e dos relatórios no SharePoint:
        renomear aqui não move pastas. O nome do cliente escolhe o modelo do Word (<code>modelo-relatorio-&lt;Cliente&gt;.docx</code>).
        Marcadores do código: <code>{'{SIGLA}'}</code> área, <code>{'{SETOR}'}</code> setor da TAG, <code>{'{AAMM}'}</code> ano e mês, <code>{'{NN}'}</code> sequência.
      </p>
      {c.clientes.map((cl, i) => (
        <section key={i} className="cartao-inicio space-y-3" aria-label={`Cliente ${cl.nome || i + 1}`}>
          <div className="grid gap-2 md:grid-cols-[1.3fr_1.3fr_1fr_auto] md:items-end">
            <label className="text-xs text-cinza">
              Cliente (contrato)
              <input className="campo mt-1 w-full text-base font-semibold" value={cl.nome} onChange={(e) => mudarCliente(i, (x) => ({ ...x, nome: e.target.value }))} aria-label="Nome do cliente" />
            </label>
            <label className="text-xs text-cinza">
              Código padrão do cliente
              <input className="campo mt-1 w-full" placeholder={CODIGO_GERAL} value={cl.codigo ?? ''} onChange={(e) => mudarCliente(i, (x) => ({ ...x, codigo: e.target.value }))} aria-label="Código padrão do cliente" />
            </label>
            <label className="text-xs text-cinza" title="TAGs no formato PREFIXO-SETOR-ÁREA-… (ex.: VS01-DWS-LAQ-120). As demais são lidas como XXXX-ÁREA-…">
              Prefixos de TAG com setor
              <input
                className="campo mt-1 w-full"
                placeholder="ex.: VS01, VM52"
                value={(cl.prefixosTag ?? []).join(', ')}
                onChange={(e) => mudarCliente(i, (x) => ({ ...x, prefixosTag: e.target.value.split(/[,;\s]+/).filter(Boolean) }))}
                aria-label="Prefixos de TAG"
              />
            </label>
            <button
              className={btnMini}
              onClick={() => confirm(`Tirar o cliente ${cl.nome || ''} e as unidades dele do cadastro? (Pastas e relatórios não são apagados.)`) && mudar((x) => ({ ...x, clientes: x.clientes.filter((_, j) => j !== i) }))}
            >
              Remover cliente
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="tabela-clientes w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-cinza">
                  <th>Unidade (pasta)</th>
                  <th>Descrição no início</th>
                  <th title="Tem planilhas de controle mensais (rotas). Sem rotas: só relatórios avulsos.">Rotas</th>
                  <th>Cidade</th>
                  <th>Código (vazio = do cliente)</th>
                  <th title="Nome do 3º nível do farol">3º nível</th>
                  <th title="Rótulo da data na anomalia">Data</th>
                  <th>Regras</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {cl.unidades.map((u, k) => (
                  <tr key={k} data-unidade={u.nome}>
                    <td>
                      <input
                        className="campo w-36"
                        value={u.nome}
                        readOnly={salvas.has(u.nome)}
                        title={salvas.has(u.nome) ? 'O nome é a pasta no SharePoint e está nas contas e relatórios: para mudar, crie uma unidade nova.' : undefined}
                        onChange={(e) => mudarUnidade(i, k, { nome: e.target.value })}
                        aria-label="Nome da unidade"
                      />
                    </td>
                    <td>
                      <input className="campo w-56" value={u.descricao ?? ''} onChange={(e) => mudarUnidade(i, k, { descricao: e.target.value })} aria-label={`Descrição de ${u.nome}`} />
                    </td>
                    <td className="text-center">
                      <input type="checkbox" checked={u.rotas} onChange={(e) => mudarUnidade(i, k, { rotas: e.target.checked })} aria-label={`${u.nome} tem rotas`} />
                    </td>
                    <td>
                      <input className="campo w-32" value={u.cidade ?? ''} onChange={(e) => mudarUnidade(i, k, { cidade: e.target.value })} aria-label={`Cidade de ${u.nome}`} />
                    </td>
                    <td>
                      <input
                        className="campo w-44"
                        placeholder={cl.codigo || CODIGO_GERAL}
                        value={u.codigo ?? ''}
                        onChange={(e) => mudarUnidade(i, k, { codigo: e.target.value })}
                        aria-label={`Código de ${u.nome}`}
                        title={`Ex.: ${exemploCodigo(u.codigo || cl.codigo || CODIGO_GERAL)}`}
                      />
                    </td>
                    <td>
                      <input className="campo w-32" placeholder="Pré-Alerta" value={u.nomePre ?? ''} onChange={(e) => mudarUnidade(i, k, { nomePre: e.target.value })} aria-label={`3º nível do farol em ${u.nome}`} />
                    </td>
                    <td>
                      <input className="campo w-28" placeholder="Data da coleta" value={u.rotuloData ?? ''} onChange={(e) => mudarUnidade(i, k, { rotuloData: e.target.value })} aria-label={`Rótulo da data em ${u.nome}`} />
                    </td>
                    <td className="space-y-0.5 text-xs whitespace-nowrap">
                      <label className="flex items-center gap-1" title="A sequência do mês conta por setor da TAG (ex.: UTI/UPS/DWS)">
                        <input type="checkbox" checked={!!u.sequenciaPorSetor} onChange={(e) => mudarUnidade(i, k, { sequenciaPorSetor: e.target.checked })} />
                        sequência por setor
                      </label>
                      <label className="flex items-center gap-1" title="A localização padrão da anomalia é a própria TAG em vez do nome da área">
                        <input type="checkbox" checked={!!u.localizacaoPorTag} onChange={(e) => mudarUnidade(i, k, { localizacaoPorTag: e.target.checked })} />
                        localização = TAG
                      </label>
                      <label className="flex items-center gap-1" title='O gráfico de execução fala em "posições" em vez de "ordens"'>
                        <input type="checkbox" checked={u.termoExecucao === 'posições'} onChange={(e) => mudarUnidade(i, k, { termoExecucao: e.target.checked ? 'posições' : undefined })} />
                        “posições”
                      </label>
                    </td>
                    <td>
                      <button className={btnMini} title="Tirar do cadastro (as pastas ficam)" onClick={() => mudarCliente(i, (x) => ({ ...x, unidades: x.unidades.filter((_, j) => j !== k) }))}>
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className={btnMini} onClick={() => mudarCliente(i, (x) => ({ ...x, unidades: [...x.unidades, { nome: '', rotas: true }] }))}>
            + Unidade
          </button>
        </section>
      ))}
      <div className="flex flex-wrap gap-2">
        <button className={btn} onClick={() => mudar((x) => ({ ...x, clientes: [...x.clientes, { nome: 'Novo cliente', unidades: [{ nome: '', rotas: true }] }] }))}>
          + Cliente
        </button>
        <button className={btnPri} onClick={() => void salvar()}>
          Salvar clientes e unidades
        </button>
        {sujo && (
          <button
            className={btn}
            onClick={() => {
              setSujo(false)
              setC(salvo)
            }}
          >
            Desfazer alterações
          </button>
        )}
      </div>
    </fieldset>
  )
}
