// Guia de uso do VibDocs: passo a passo de cada parte do site (criar, preencher, salvar e exportar o relatório…).
import type { ReactNode } from 'react'

interface Secao {
  id: string
  titulo: string
  corpo: ReactNode
}

const Passos = ({ itens }: { itens: ReactNode[] }) => (
  <ol className="ajuda-passos">
    {itens.map((x, i) => (
      <li key={i}>{x}</li>
    ))}
  </ol>
)

const SECOES: Secao[] = [
  {
    id: 'comecar',
    titulo: 'Primeiro acesso',
    corpo: (
      <>
        <p>O VibDocs funciona no Edge ou no Chrome de um computador. Os dados ficam no SharePoint; o site lê a pasta que o OneDrive sincroniza.</p>
        <Passos
          itens={[
            <>Abra o OneDrive e confira que a pasta “Integração de Dados Pruftechnik MGS VSB – Documentos” está sincronizada.</>,
            <>No VibDocs, clique em <b>Escolher pasta</b> e selecione essa pasta. O navegador pede permissão: clique em <b>Permitir</b>. Nas próximas vezes, clique em <b>Abrir Integração de Dados</b>.</>,
            <>Escolha seu nome e digite a senha. Primeira vez? Clique em <b>Criar conta</b>: a conta fica aguardando até o administrador aprovar.</>,
          ]}
        />
        <p className="ajuda-dica">Sem a pasta, dá para importar a planilha de controle (.xlsx) e baixar o rascunho; mas nada fica salvo no SharePoint.</p>
      </>
    ),
  },
  {
    id: 'criar',
    titulo: 'Criar um relatório',
    corpo: (
      <>
        <Passos
          itens={[
            <>
              No <b>Início</b>, clique na usina. Abre primeiro a <b>visão da usina</b>: cada área do mês com o status do relatório (Falta, Rascunho,
              Em revisão, Emitido), anomalias, alarmes e quem está nela, mais os gráficos de anomalias por mês e de condição dos equipamentos.
              Clique na área (ou escolha a sigla no topo) para abrir o relatório; o botão <b>Visão da usina</b> volta para o resumo.
            </>,
            <>
              O VibDocs lê a planilha de controle do mês e monta o relatório: equipamentos, condições e o histórico dos meses anteriores. Se a área
              já tem rascunho, ele abre de onde parou.
            </>,
            <>
              Situações que se repetem? Na aba <b>Relatório</b>, use <b>Herdar do mês anterior</b>: as anomalias do mês passado vêm para os mesmos
              equipamentos (a data da medição fica em branco).
            </>,
            <>
              Relatório fora da planilha? Use o <b>+</b> da barra lateral (relatório avulso).
            </>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'anomalias',
    titulo: 'Preencher as anomalias',
    corpo: (
      <>
        <Passos
          itens={[
            <>
              Na aba <b>Equipamentos</b>, confira a condição de cada um (1 a 4). Alerta e alarme viram páginas de anomalia.
            </>,
            <>
              Clique na <b>TAG</b> (nas abas Equipamentos ou Anomalias) para ver a <b>linha do tempo</b> do equipamento: um ponto por mês com
              relatório, com a condição, o GUT principal, o modo de falha e o código. <b>Abrir</b> leva ao relatório daquele mês (o atual é salvo
              antes).
            </>,
            <>
              Imagem copiada (print do Omnitrend, foto)? Com a anomalia aberta, é só <b>Ctrl+V</b>. Em <b>Marcar</b>, desenhe seta, círculo,
              retângulo ou um texto curto, em vermelho ou amarelo; clique numa marca para trocar a cor ou remover, e use <b>Desfazer</b>. As marcas
              saem na prévia, no PDF e no Word, e dá para mudar depois: a imagem original nunca é alterada.
            </>,
            <>
              Na aba <b>Anomalias</b>, escolha o equipamento à esquerda. No topo aparece a <b>nota do equipamento</b>, se houver (o que a equipe já
              sabe dele). Use <b>+ Adicionar nota do equipamento</b> para registrar algo que o próximo técnico precisa saber.
            </>,
            <>
              Data da medição: com o equipamento vinculado ao banco do Omnitrend, ela vem sozinha da última coleta (selo <b>do banco</b>). Digite
              para trocar.
            </>,
            <>
              Em cada parte (motor, bomba…), escolha a <b>falha</b>: os textos padrão de situação e recomendação entram sozinhos. O que você escrever
              no campo do técnico sai numa linha abaixo.
            </>,
            <>Arraste ou cole as imagens (tendência, espectro, foto). Em “Posição livre”, ajuste na prévia.</>,
            <>
              Por último, o <b>GUT</b>: escolha o modo de falha e as notas G, U e T (passe o mouse para ver o critério de cada nota). Ele define a
              condição e sai no relatório abaixo do quadro de alarme.
            </>,
            <>Clique em <b>Finalizar</b> quando a página estiver pronta.</>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'salvar',
    titulo: 'Salvar, escolher o conteúdo e exportar',
    corpo: (
      <>
        <Passos
          itens={[
            <>
              O rascunho é <b>salvo sozinho</b> 1,5 s depois de cada alteração, no navegador e na pasta do SharePoint (o ponto verde no topo mostra
              “Salvo às …”). Ctrl+Z desfaz.
            </>,
            <>
              Na aba <b>Relatório</b>, em <b>Conteúdo do relatório</b>, desmarque o que não deve sair (gráficos de tendência, indicadores de
              execução, linha do GUT…). A numeração se ajusta.
            </>,
            <>
              Confira na <b>prévia</b> (lado direito) e exporte em <b>Exportar PDF</b> ou <b>Exportar Word</b>. Com o modelo do Word carregado, o
              arquivo sai no layout do modelo.
            </>,
            <>
              Ao exportar (PDF ou Word), o status passa sozinho para <b>Emitido</b> (dá para voltar no seletor de status no topo). O Word exportado
              também fica guardado em VibDocs/emitidos/usina/ano/mês no SharePoint; o PDF fica onde você salvar na janela de impressão.
            </>,
          ]}
        />
      </>
    ),
  },
  {
    id: 'bancos',
    titulo: 'Bancos de vibração (Omnitrend)',
    corpo: (
      <>
        <Passos
          itens={[
            <>
              Na barra lateral, abra <b>Banco de vibração</b>, escolha a usina e o banco. Ou use <b>Abrir arquivo .mdb</b> para um banco que não
              está na pasta.
            </>,
            <>Escolha a máquina: tendência dos globais, alarmes e espectro. “Só as coletadas no último mês” filtra o que foi medido agora.</>,
            <>
              No espectro: arraste para dar zoom, use harmônicos, bandas laterais, delta e as frequências de rolamento do banco. “Enviar ao relatório”
              leva o gráfico para a anomalia.
            </>,
            <>
              Para <b>vincular</b> uma TAG, clique em <b>Banco</b> na linha do equipamento (aba Equipamentos ou página da anomalia), escolha a máquina
              na árvore e confirme <b>Vincular</b>. Depois disso a data da medição e os gráficos vêm sozinhos.
            </>,
          ]}
        />
        <p className="ajuda-dica">
          Banco “só na nuvem” não abre com o OneDrive fechado. Abra o OneDrive (ele baixa o arquivo) ou baixe o .mdb do SharePoint.
        </p>
      </>
    ),
  },
  {
    id: 'saude',
    titulo: 'Saúde dos ativos (todas as técnicas)',
    corpo: (
      <>
        <p>
          A tela <b>Saúde dos ativos</b> (ícone de coração na barra lateral) junta as técnicas preditivas num índice de 0 a 100 por equipamento e
          por usina. Cada técnica dá a condição do mês (1 Normal = 100, 2 Pré-alerta = 70, 3 Alerta = 40, 4 Alarme = 10); o tipo do equipamento
          define o peso de cada técnica, e a usina é a média ponderada pela criticidade (P 1,2 · A 1 · B 0,9 · C 0,8).
        </p>
        <Passos
          itens={[
            <>Escolha a usina e o mês. A vibração vem sozinha da planilha de controle.</>,
            <>
              Lance as outras técnicas (termografia, óleo, ultrassom, análise elétrica) escolhendo a condição na célula. Técnica sem medição no mês
              usa a última dos 3 meses anteriores (aparece entre parênteses).
            </>,
            <>Ajuste o tipo e a criticidade de cada equipamento na própria linha.</>,
            <>
              Em <b>Critérios e pesos</b>, o administrador muda o peso de cada técnica por tipo de equipamento e as faixas (Bom, Atenção, Crítico).
            </>,
          ]}
        />
        <p className="ajuda-dica">Os resultados ficam em VibDocs/saude/usina/AAAA-MM.json; os critérios em VibDocs/config/saude-criterios.json.</p>
      </>
    ),
  },
  {
    id: 'portal',
    titulo: 'Portal do cliente',
    corpo: (
      <p>
        O <b>Portal do cliente</b> mostra o que o cliente vê: o índice de cada usina, a evolução dos últimos meses, os equipamentos em atenção ou
        críticos com o diagnóstico, a recomendação e o prazo do GUT do último relatório emitido, e a lista de relatórios emitidos. Quem tem o
        papel <b>Cliente (portal)</b> entra direto nele e só lê; o administrador escolhe as usinas de cada cliente em Usuários e acesso.
      </p>
    ),
  },
  {
    id: 'revisao',
    titulo: 'Comentários do revisor e painel em PDF',
    corpo: (
      <>
        <p>
          Com o relatório <b>Em revisão</b>, o revisor (ou o administrador) clica no balão <b>💬</b> ao lado do código e comenta o relatório inteiro ou
          uma anomalia. O técnico vê o número de comentários abertos no balão e na aba Anomalias, responde e marca <b>Resolvido</b>. Ao emitir com
          comentários abertos, o VibDocs pergunta antes. O cliente não vê os comentários.
        </p>
        <p>
          <b>PDF do painel</b> (na página da usina): uma página com o resumo do mês (áreas, condição dos equipamentos e os que estão em alerta ou
          alarme com a recomendação) para ler no celular. Fica em VibDocs/paineis/usina/AAAA-MM.pdf e é refeito sempre que um relatório da usina é
          emitido.
        </p>
        <p className="ajuda-dica">Cada comentário, resposta e resolução é um arquivo em …/rascunhos/usina/AAAA/MM/área/comentarios: dois colegas nunca gravam o mesmo arquivo.</p>
      </>
    ),
  },
  {
    id: 'demo',
    titulo: 'Demonstração',
    corpo: (
      <p>
        O endereço do VibDocs com <b>?demo</b> no fim abre uma demonstração completa com dados fictícios (dois clientes, 4 unidades, 6 meses, relatórios,
        anomalias, imagens, comentários do revisor, bancos de vibração, histórico preditivo desde 2022, colegas online), tudo guardado só no navegador,
        sem SharePoint. A faixa no rodapé troca a conta (Administrador, Editor, Revisor, Clientes) e <b>Recomeçar</b> apaga o que foi feito.
      </p>
    ),
  },
  {
    id: 'historico',
    titulo: 'Histórico preditivo',
    corpo: (
      <p>
        A aba <b>Histórico</b> mostra o site Histórico Preditivo inteiro (com a senha dele). Na página da anomalia, o botão <b>Relatórios
        antigos</b> abre o Histórico com a TAG do equipamento já copiada: é só colar (Ctrl+V) na busca.
      </p>
    ),
  },
  {
    id: 'equipe',
    titulo: 'Quem está online e o selo da nuvem',
    corpo: (
      <>
        <p>
          Nos cartões das usinas aparecem os rostos (iniciais) de quem está com o VibDocs aberto naquela usina. Passe o mouse para ver onde cada
          pessoa está. Se alguém abrir a mesma área que você, aparece uma faixa amarela no topo do relatório: combinem quem edita, porque duas
          pessoas salvando ao mesmo tempo fazem a última gravação valer.
        </p>
        <p>
          O ícone de nuvem no fim da barra lateral diz se o que você salva está chegando ao SharePoint: <b>ponto verde</b> = salvo na nuvem,
          <b> cinza</b> = verificando (leva alguns minutos depois de abrir), <b>âmbar piscando</b> = o OneDrive deste computador parou de enviar.
          Clique no ícone para ver o que fazer.
        </p>
        <p className="ajuda-dica">A presença tem atraso de 1 a 3 minutos (tempo do OneDrive sincronizar).</p>
      </>
    ),
  },
  {
    id: 'admin',
    titulo: 'Administração',
    corpo: (
      <>
        <Passos
          itens={[
            <>
              Menu da conta (bolinha com a inicial) › <b>Usuários e acesso</b>: aprove contas novas, escolha o papel (Administrador, Editor, Editor (revisor), Leitor, Cliente)
              e as usinas de cada pessoa.
            </>,
            <>
              <b>Cadastros › Clientes e unidades</b>: cada empresa atendida (contrato) com as suas unidades. Por unidade: se tem rotas mensais, cidade,
              padrão do código do relatório (<code>{'{SIGLA}'}</code>, <code>{'{SETOR}'}</code>, <code>{'{AAMM}'}</code>, <code>{'{NN}'}</code>), nome do 3º nível do farol e
              regras da TAG. O nome da unidade é o nome da pasta no SharePoint; o do cliente escolhe o modelo do Word
              (<code>modelo-relatorio-&lt;Cliente&gt;.docx</code>). Sem cadastro, vale o contrato Vallourec.
            </>,
            <>
              <b>Cadastros</b>: critérios do GUT, textos padrão, nomes do farol, textos do relatório, equipamentos (nome, localização, foto e nota),
              avisos no Teams e fluxos.
            </>,
            <>
              <b>Atualizar dados</b> (no Início): abre os fluxos do Power Automate que copiam os bancos e as planilhas das usinas. Clique em
              “Executar” na página do fluxo.
            </>,
          ]}
        />
        <p className="ajuda-dica">O acesso aos arquivos em si é a permissão do SharePoint; o VibDocs controla o que cada pessoa vê e edita no site.</p>
      </>
    ),
  },
  {
    id: 'problemas',
    titulo: 'Problemas comuns',
    corpo: (
      <ul className="ajuda-lista">
        <li>
          <b>“Não consegui ler o banco”</b>: OneDrive fechado ou arquivo só na nuvem. Abra o OneDrive.
        </li>
        <li>
          <b>Minha conta não aparece</b>: ela está aguardando aprovação do administrador.
        </li>
        <li>
          <b>Não consigo editar</b>: seu perfil é Leitor ou o relatório é de uma usina que não está liberada para você.
        </li>
        <li>
          <b>Planilha do mês não aparece</b>: o fluxo copia as planilhas para a pasta central; peça ao administrador para rodar “Atualizar dados”.
        </li>
        <li>
          <b>Nunca apague a pasta sincronizada</b> do computador para liberar espaço: isso apaga no SharePoint. Use “Liberar espaço” no OneDrive.
        </li>
      </ul>
    ),
  },
]

export function Ajuda() {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pt-8 pb-16 lg:px-10">
      <header className="surgir-lista">
        <p className="text-sm text-cinza">Ajuda</p>
        <h1 className="titulo-grande mt-1 text-4xl">Como usar o VibDocs</h1>
        <p className="mt-2 max-w-2xl text-grafite">Do primeiro acesso ao relatório emitido, passo a passo.</p>
      </header>
      <div className="mt-8 grid gap-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="Seções da ajuda" className="lg:sticky lg:top-6 lg:self-start">
          <ol className="space-y-1 text-sm">
            {SECOES.map((s, i) => (
              <li key={s.id}>
                <a className="ajuda-indice" href={`#ajuda-${s.id}`}>
                  <span className="text-cinza">{i + 1}.</span> {s.titulo}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="space-y-6">
          {SECOES.map((s, i) => (
            <section key={s.id} id={`ajuda-${s.id}`} tabIndex={-1} className="cartao-inicio ajuda-secao" aria-labelledby={`ajuda-t-${s.id}`}>
              <h2 id={`ajuda-t-${s.id}`} className="titulo text-xl">
                <span className="text-cinza">{i + 1}.</span> {s.titulo}
              </h2>
              <div className="mt-3 space-y-3 text-[15px] leading-relaxed">{s.corpo}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
