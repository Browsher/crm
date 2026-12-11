# Modo ligação (fatia 5 da facilitação do vendedor)

Data: 10/12/2026. Base observada: `5bbb5231` (`origin/main`, depois do PR #104).
Estado: aprovada pelo usuário em 10/12/2026, depois da revisão de um leitor
independente. Direção visual: opção A do canvas "Modo ligação: opções".
Relacionado: `2026-12-07-ligacao-rapida-design.md` (fatia 1, que previu esta
como fatia 5) e o PR #105 aberto (`feat/telefones-icones`), que troca os botões
de texto do componente de telefones por ícones e tira o Copiar.

Marcas usadas abaixo: *(Decisão do Claude)* é escolha do assistente, ainda não
confirmada pelo usuário. O resto veio do usuário ou do código.

## Intenção

O vendedor puxa empresas para a prospecção dele (Banco e Google) e muitas
ficam paradas, sem nenhuma ligação. O modo ligação é para trabalhar essa pilha:
o vendedor liga o modo, escolhe quais empresas entram, e a tela mostra uma
empresa por vez com o número grande e o botão Ligar. Ele registra como foi e a
tela já mostra a próxima, sem voltar à lista.

Quem usa: o vendedor, com o CRM aberto no notebook e o celular da empresa ao
lado (às vezes o CRM no próprio celular), como registrado na fatia 1.

Sucesso é: uma tarde de discagem sem abrir card, sem rolar lista e sem fechar
painel. Clique em Ligar, um clique no resultado, "Registrar e próxima".

## Quem entra no modo

Só empresas da prospecção pessoal do vendedor na situação **A contatar**: ele
puxou, mas nunca registrou contato. No banco isso é
`empresa_vinculo.iniciada_em IS NULL` e sem fila do próprio vendedor
(`db/migracoes/0064_telefones_resumos.sql:76`). É exatamente o filtro
`disponibilidade=disponivel` que `prospeccao_pessoal` já aceita
(`0064:169`).

Não entram: retornos do Meu dia, empresas em atendimento, Funil, Carteira,
Sem interesse.

Dois vendedores nunca disputam a mesma empresa: `empresa_vinculo.empresa_id`
é chave primária e `empresa_vincular_entrega`
(`0060_arquivamento_legado.sql:307`) trava a empresa e recusa quem não é o
dono. O modo não precisa de proteção própria contra isso.

## Como é hoje (medido em `origin/main`)

- **Localizar empresas** (`app/fila/localizar`) lista a prospecção pessoal, 20
  por página, por data de entrada decrescente, com filtros de origem, nicho,
  bairro, disponibilidade e outros (`src/lib/prospeccao-pessoal.ts`).
- **Registrar e próxima** já existe no painel de atendimento aberto pela
  Localizar (fatia 1). A ordem da página fica em `sessionStorage`
  (`app/fila/localizar/proxima.ts`). A próxima empresa "A contatar" é aberta
  pelo mesmo comando do botão "Iniciar atendimento".
- **Iniciar atendimento** (`atendimento_iniciar`, operação `iniciar` em
  `atendimento_executar`, `0063`) só preenche `iniciada_em` e sobe a versão.
- **Registrar contato** (`contato_registrar_direto`) também preenche
  `iniciada_em` quando está vazio (`coalesce`), e confere dono e versão. Não
  exige que o atendimento tenha sido iniciado antes.
- **Tipos de contato** (`src/features/contato/tipos.ts`): `nao_liguei`,
  `nao_atendeu`, `retornar_depois`, `sem_interesse`, `interessado`,
  `acompanhamento`. O banco recusa `acompanhamento` quando a empresa não é
  cliente e não tem negociação aberta (`0063_agenda_contato_sem_data.sql:48`),
  o que vale para toda empresa "A contatar". `retornar_depois` exige próximo
  passo, e o banco exige próximo passo e data juntos (`0063:45`).
- **Atividade** vem sempre nula nos resumos (`'atividade',NULL`,
  `0064:62`).
- **Histórico de uma empresa**: `lerHistorico`
  (`src/features/contato/historico.ts`), uma leitura por empresa.
- **Destino por tipo** (`atendimento_executar`): `sem_interesse` arquiva;
  `interessado` e `retornar_depois` criam fila e negociação (vão para o Funil);
  `nao_atendeu` só grava o contato e deixa a empresa "Em atendimento".
- **Telefones da empresa** (`src/components/crm/telefones-empresa.tsx`):
  lista os números com Ligar e WhatsApp. O PR #105 está mudando a aparência.

## Objetivos

1. Um botão **Modo ligação** na tela Localizar empresas.
2. Um painel **Começar modo ligação** que monta a sequência a partir dos
   filtros: origem, nicho e bairro, sempre só "A contatar".
3. Uma tela de foco com uma empresa por vez, o número em destaque e o botão
   Ligar.
4. Resultado em quatro botões grandes, e "Registrar e próxima" grava pelo
   comando de sempre e mostra a próxima.
5. Um botão **Ver histórico**, desativado quando a empresa não tem contatos.

## Fora do escopo

- Retornos do Meu dia e empresas em atendimento dentro do modo.
- Discador integrado (o Ligar continua sendo `tel:`), cronômetro de chamada e
  gravação.
- "Não atendeu" voltar sozinho, contador de tentativas, resultado por número e
  resultado de WhatsApp (fatia 2). Decisão do usuário em 10/12/2026: até a
  fatia 2, quem registra "Não atendeu" tira a empresa de "A contatar"; ela
  fica "Em atendimento", sem retorno marcado, e não volta ao modo ligação.
  O item entra em `docs/db/divida-tecnica.md` junto da fatia 2.
  *Atualizado em 10/12/2026, com a fatia 2 já na main: a empresa continua
  saindo de "A contatar" e não volta ao modo, mas sem data volta sozinha no
  Meu dia como "tentar de novo", e o contato leva o número e o canal tocados
  no modo. "Mandei mensagem no WhatsApp" e a hora do retorno ficam fora do
  modo nesta fatia. Ver "Fatia modo ligação" em `docs/db/divida-tecnica.md`.*
- Contadores do dia que dependam de consulta nova ("Hoje: 14 ligações, 4
  conversas", do mockup). *(Decisão do Claude: pede leitura nova no banco e
  não muda a discagem. O cabeçalho mostra o progresso da rodada, que já está
  na tela.)*
- "Continuar de onde parei", do mockup. *(Decisão do Claude: como registrar
  tira a empresa de "A contatar", começar de novo com os mesmos filtros já
  continua de onde parou. Só as puladas voltam ao início.)*
- Mudar o "Registrar e próxima" do painel de atendimento, de `AtendimentoNaLista`
  ou de `busca-dialogo.tsx`. A dívida da fatia 1 dizia que o modo ligação
  resolveria esses pontos de entrada; as empresas deles também estão na
  Localizar com o filtro de origem, e por isso entram no modo. Os painéis
  continuam como estão. *(Decisão do Claude.)*

## O que esta fatia não pode fazer

- **Criar outro caminho de gravação.** O registro usa `contato_registrar_direto`
  com a mesma chave idempotente, rascunho em sessão e guarda de saída do
  formulário de contato.
- **Mudar destino de resultado.** "Tem interesse" e "Pediu para ligar depois"
  continuam levando ao Funil, "Sem interesse" continua arquivando.
- **Tirar empresa de "A contatar" sem registro.** Abrir e pular não gravam nada.
- **Pôr regra de dono no TypeScript.** Quem pode ler e gravar continua sendo
  decidido pelo banco.

## Abordagens consideradas

Escolhida pelo usuário entre três mockups:

1. **Foco, uma empresa por vez (escolhida).** Tela cheia com a empresa da vez,
   número grande, resultados em botões grandes e "Registrar e próxima". Mais
   rápida para uma tarde de discagem; mostra pouco contexto, compensado por
   "Ver ficha" e "Ver histórico".
2. **Lista e painel.** Sequência à esquerda e empresa à direita, com histórico e
   o formulário de hoje. Mais contexto, tela carregada e mais cliques por
   registro.
3. **Barra no rodapé.** O CRM normal com uma barra fixa de ligação. Muda menos o
   sistema, mas disputa espaço com os painéis laterais e precisa sobreviver à
   navegação.

## Desenho

### 1. Entrada

Na Localizar empresas, um botão primário **Modo ligação** com ícone de telefone,
ao lado do título. Abre o painel **Começar modo ligação**:

- Texto: "Só entram empresas da sua prospecção que ainda não tiveram contato
  seu. Você liga, registra e já vai para a próxima."
- Campos **Origem** (Google e Banco, Google, Banco), **Nicho** e **Bairro**, já
  preenchidos com os filtros atuais da Localizar. As opções de nicho e bairro
  são as que `prospeccao_pessoal` já devolve.
- Os outros filtros ativos da Localizar (nome, CNPJ, CNAE, UF, cidade, CEP,
  porte, abertura) vão junto para a rodada e aparecem numa linha "Também
  filtrando por: …", com o link **Limpar estes filtros**. Assim o N bate com o
  que a rodada vai mostrar. O filtro de disponibilidade é sempre substituído
  por `disponivel`. *(Decisão do Claude.)*
- Caixa **Pular empresas sem telefone**, marcada.
- Linha de resumo: "**N empresas** para ligar, as mais recentes primeiro." N é
  o `total` que `prospeccao_pessoal` devolve com esses filtros e
  `disponibilidade=disponivel`.
- Botão **Começar N ligações**. Com N = 0, o botão fica desativado e o resumo
  diz "Nenhuma empresa a contatar com esses filtros".

*(Decisão do Claude.)* O mockup mostrava quantas empresas sem telefone seriam
puladas. Isso pede contagem nova no banco; a fatia pula as sem telefone à
medida que avança e não mostra a contagem.

### 2. Rota

Uma página nova, `app/fila/ligacao/page.tsx`, só para `vendedor`, com os
filtros na URL (o mesmo formato de `urlPessoal`). Recarregar a página mantém a
rodada. *(Decisão do Claude: rota própria em vez de painel sobreposto, porque a
tela de foco é cheia e precisa sobreviver a recarregar.)*

A sequência é lida página a página de `prospeccao_pessoal` com
`disponibilidade=disponivel`. Como cada registro tira a empresa do filtro, a
próxima é sempre "a primeira da lista que não foi pulada nesta rodada". A
rodada fica em `sessionStorage` (chave com os filtros) e guarda: o N do início,
as puladas, as puladas sem telefone, a quantidade registrada e o id da empresa
da vez. *(Decisão do Claude.)*

**Envio pendente e recarregar** *(Decisão do Claude)*:
- Ao abrir ou recarregar, se a empresa da vez tem envio pendente na sessão
  (`crm:contato:v1:<id>`), a tela volta para ela e mostra "Confirmar envio
  anterior", como o formulário faz hoje, mesmo que ela já tenha saído de
  "A contatar". Só depois de confirmado o modo avança.
- **Pular** e **Sair** ficam bloqueados enquanto há envio pendente.
- **Pular** com resultado marcado e sem envio descarta o rascunho daquela
  empresa (`descartarRascunhoContato`), para ele não reaparecer na Localizar
  nem no "Recomeçar com as puladas".

### 3. Tela de foco

Cabeçalho verde fixo: "Modo ligação", os filtros da rodada ("Minha prospecção:
Restaurantes, Savassi"), barra de progresso com "X de N" e o botão **Sair**.
O progresso conta registradas, puladas e puladas sem telefone desta rodada
sobre o N do início, para chegar a N no fim. *(Decisão do Claude.)*

Bloco principal:

- Etiqueta "A contatar", nome da empresa, nicho e bairro/cidade. O nicho
  substitui a atividade, que vem sempre nula nos resumos.
- Nome do contato, se houver ("Falar com <nome>"), senão "Telefone principal".
- O primeiro número em fonte grande e o botão **Ligar** (`tel:`), grande.
- Ações menores: **WhatsApp** do mesmo número, **Outro número (N)** que abre o
  componente Telefones da empresa na variante completa, e **Ver ficha**, que
  abre os dados da empresa sem sair do modo.

Quadro **Sobre a empresa**: origem e data em que entrou, porte e ano de
abertura, e o botão **Ver histórico**.

- O estado do botão vem de `lerHistorico` da empresa da vez, lido quando ela
  aparece na tela (uma leitura que já existe, não uma consulta nova).
- Com contatos registrados: "Ver histórico (N)", que abre a linha do tempo de
  sempre (`src/features/contato/linha-do-tempo.tsx`) num painel lateral, sem
  perder o que está marcado em "Como foi?".
- Sem contatos: o botão aparece desativado e, abaixo, "Nenhum contato
  registrado ainda". Os dois textos ficam em elementos separados, como pede
  `PREFERENCIAS.md`.
- Observação: pela regra de "A contatar", quase toda empresa do modo vem sem
  contatos. O usuário pediu o botão mesmo assim.

### 4. Como foi?

Quatro botões grandes, que funcionam como uma escolha única (radio):

| Botão | Tipo gravado | Texto menor |
|---|---|---|
| Não atendeu | `nao_atendeu` | Liguei, não falei com ninguém |
| Pediu para ligar depois | `retornar_depois` | Falei, ligar em outro momento |
| Sem interesse | `sem_interesse` | Falei, não tem interesse |
| Tem interesse | `interessado` | Falei, quer conversar |

`acompanhamento` ("Combinamos o próximo passo") não aparece, porque o banco
recusa em fase inicial. `nao_liguei` vira o **Pular**.

- Teclas **1 a 4** escolhem o resultado quando o foco não está num campo de
  texto. *(Decisão do Claude.)*
- **Pediu para ligar depois** abre: atalhos de data **Hoje, mais tarde**,
  **Amanhã**, **Em 1 semana** e **Escolher data**, e o campo obrigatório **O que
  fazer no retorno**, já preenchido com "Ligar de novo" e editável.
  *(Decisão do Claude: o banco exige próximo passo para esse tipo; o texto
  pronto evita digitar a cada ligação.)* "Hoje, mais tarde" grava a data de
  hoje (a data de retorno é só dia, sem hora).
- A data também é obrigatória, porque o banco exige próximo passo e data
  juntos. **Amanhã** já vem marcado. *(Decisão do Claude.)*
- **Tem interesse** mostra os mesmos campos de próximo passo e data, mas
  opcionais, como no formulário da Prospecção hoje. Se um for preenchido, o
  outro passa a ser obrigatório. *(Decisão do Claude.)*
- **Nota**, opcional, recolhida num "Adicionar nota" para não alongar a tela.
  *(Decisão do Claude.)*
- **Registrar e próxima** fica desativado até escolher o resultado, com
  "Escolha o que aconteceu", como no formulário da Prospecção.
- **Pular esta empresa** não grava nada e mostra a próxima.

### 5. Registrar e próxima

1. Grava pelo comando de sempre (`contato_registrar_direto`), com a versão da
   empresa lida na sequência. Não chama "Iniciar atendimento" antes: o próprio
   registro preenche `iniciada_em`. *(Decisão do Claude: assim abrir e pular não
   tiram a empresa de "A contatar".)*
2. Se o resultado levou a empresa ao Funil ou ao Sem interesse, mostra o aviso
   curto da fatia 1 ("<Nome> foi para o Funil." com o link **Abrir**) no topo da
   próxima empresa.
3. Mostra a próxima empresa da sequência.

Casos de erro:

- **Falhou o registro:** não avança, o erro aparece como hoje e o rascunho fica.
- **Versão desatualizada** (a empresa mudou em outra aba): mostra o erro e
  oferece **Pular**; a empresa sai da rodada.
- **Acabou a sequência:** tela "Você ligou para todas as empresas desta
  rodada", com quantas foram registradas, puladas e puladas sem telefone, e os
  botões **Recomeçar com as puladas** e **Voltar para Localizar**. As sem
  telefone não entram no recomeço.
- **Sair** com resultado escolhido e não registrado pede confirmação, pela
  guarda de saída de sempre.

### 6. Celular

A tela empilha: cabeçalho compacto, bloco da empresa, quadro "Sobre a empresa"
abaixo, resultados em duas colunas. Alvos de pelo menos 44 px e o retorno de
toque do design system. No celular as teclas 1 a 4 não aparecem.

## Testes (TDD, o teste falha primeiro)

- **Unitário:** escolha da próxima empresa (pula as puladas e as sem telefone
  quando marcado), contagem do progresso, data dos atalhos de retorno no fuso
  de São Paulo, mapeamento botão para tipo.
- **DOM:** os quatro botões como escolha única e as teclas 1 a 4; "Registrar e
  próxima" desativado sem escolha; retorno com próximo passo e data
  obrigatórios e "Amanhã" marcado; Pular e Sair bloqueados com envio
  pendente; recarregar com envio pendente volta à empresa dele; "Ver
  histórico" ativo e desativado com o texto abaixo; tela de fim da rodada.
- **Integração (banco):** registrar contato numa empresa "A contatar" sem
  iniciar antes grava o contato, preenche `iniciada_em` e tira a empresa de
  `disponibilidade=disponivel`.
- **E2E:** entrar pelo botão da Localizar com filtros, registrar "Não atendeu"
  e ver a próxima, pular e ver a próxima, registrar "Tem interesse" e ver o
  aviso de Funil, chegar ao fim da rodada.

## Documentos que esta fatia fecha

- `docs/db/divida-tecnica.md`: tira a fatia 5 da lista de seguintes, registra o
  que ficou de fora (contadores do dia, contagem de sem telefone,
  "Continuar de onde parei") e a tabela de verificação manual (ligar pelo
  celular e pareado a partir da tela de foco, teclas 1 a 4 no notebook).
- `docs/design/design-system-atual.md`: botões de resultado grandes, se
  virarem componente.
- `docs/db/fundacao.md`, se a leitura da sequência mudar de forma.

## Base de código

A fatia parte de `main`. O PR #105 (ícones no componente de telefones) muda a
aparência de `telefones-empresa.tsx`, não a interface dele. Se ele entrar
antes, a branch desta fatia é atualizada a partir de `main` e os textos dos
botões de telefone seguem o que ele definiu.

## O que fica com quem constrói

- Componentização: o que vira componente em `src/components/crm` e o que fica
  na página, respeitando que `features/` não importa de outra `features/`.
- Quantas empresas ler por vez e quando buscar a página seguinte.
- Onde o aviso de Funil aparece exatamente e por quanto tempo.
- O formato da chave de `sessionStorage` da rodada.
- Se "Ver ficha" abre o diálogo de dados que já existe ou um painel lateral.
