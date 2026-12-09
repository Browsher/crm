# Ligação rápida (fatia 1 da facilitação do vendedor)

Data: 07/12/2026. Base observada: `f117e33` (main, PR #102).
Estado: aprovada pelo usuário em 09/12/2026, depois da revisão de um leitor independente.
Relacionado: mapa de atritos do vendedor feito na mesma conversa (resumo em
"Fatias seguintes", no fim).

## Intenção

Para fechar uma venda, o vendedor precisa tentar muitos números. Hoje cada
tentativa custa telas e cliques: o número não aparece no card, fica escondido
atrás de "Ver empresa" ou "Dados da empresa", e ninguém consegue clicar nele.
O vendedor trabalha com o CRM aberto no notebook e o celular da empresa ao lado,
e às vezes usa o CRM no próprio celular. Ele liga ou chama no WhatsApp, e as
duas opções precisam estar à mão.

Sucesso é: de qualquer tela em que o vendedor decide ligar, o número está à
vista e a um clique de virar ligação ou conversa no WhatsApp. Depois de
registrar o resultado, ele segue para a próxima empresa sem voltar à lista.

## Como é hoje (medido no código)

- **Card** (`src/components/crm/card-empresa.tsx:14`): CNPJ, CNAE, Atividade
  (sempre "Não informado"), localização, origem e data. Sem telefone. Os resumos
  que alimentam o card (`empresa_resumos_base`,
  `db/migracoes/0060_arquivamento_legado.sql:165`) não trazem telefone.
- **Painel de atendimento** (`app/fila/atendimento/painel.tsx:103-124`): o
  telefone está em "Dados da empresa", e essa vista esconde o formulário. O
  histórico fica abaixo do formulário (`app/fila/formulario.tsx:49`).
- **Formulário** (`src/features/contato/formulario.tsx:38`): na Prospecção já
  começa marcado em "Não liguei". Um clique distraído em "Registrar" grava isso.
  No Funil (`app/funil/modal.tsx:102`) e na Carteira
  (`app/carteira/[id]/ficha.tsx:138,214`) começa em "acompanhamento"
  (`rascunhoInicial(true)`, `src/features/contato/rascunho.ts:11`), e a guarda
  de saída compara com esse ponto de partida.
- **Depois de salvar**, o painel fica aberto mostrando "Atendimento registrado."
  Para a próxima empresa, o vendedor fecha, rola a lista e clica de novo. São 6
  a 7 cliques por empresa.
- **Meu dia** (`app/meu-dia/painel.tsx:162-170`): a consulta já carrega
  `telefone`, `contatoNome` e `ultimoContato`
  (`src/lib/agenda-atendimento.ts:10-12`), mas a linha não mostra nenhum deles.
- **Carteira** (`app/carteira/lista.tsx`): o card mostra o nome do contato, mas
  não o telefone.
- **Funil** (`src/features/funil/consulta.ts:127`, `app/funil/modal.tsx:435`):
  mostra só o telefone principal, e só depois de 3 cliques.
- **Google, vendedor**: o gestor vê "WhatsApp confirmado" na entrega
  (`app/fila/google/entrega.tsx:73`), mas o vendedor recebe o card simples
  (`:71`), sem esse selo. `canais_verificados` guarda tipos de canal
  (`'whatsapp'`, `'fixo'`), não números
  (`0042_google_criterios_rodadas.sql:279`). O número é
  `google_resultado.dados->>'telefone'`.
- **Nenhum `tel:` ou `wa.me`** existe em `app/` ou `src/components`. Botão de
  copiar só existe para a senha provisória (`app/usuarios/senha.tsx:8`), que
  serve de precedente para o "Copiado".
- **Telefones de entregas do Google para empresa que já existia** ficam só em
  `google_resultado.dados`: a entrega cria `empresa` só quando a empresa é nova
  (`0060:528-552`), e o número novo não vai para `empresa` nem para
  `empresa_dados_cadastrais`.
- **Onde os números estão guardados:** `empresa.telefone` é o principal (10 ou
  11 dígitos, sem 55; `0014_empresa.sql:9`, opcional para empresas do Google).
  `empresa_dados_cadastrais.telefones` guarda a lista completa da origem (até
  30; `0038_busca_empresas.sql`). `empresa.contato_nome` existe, mas só aparece
  na Carteira.
- **Por onde o telefone sai do banco hoje:**
  - `empresa_detalhes_ler` (`0056_resumos_gestor.sql:77-96`): só para o gestor
    ou para o vendedor dono do vínculo.
  - `lerEmpresasAtendimento` (`src/server/atendimento/consulta.ts:46`): lê
    `e.telefone` das empresas do próprio vendedor.
  - Listagem do gestor (`src/features/empresas/listagem.ts:81`).
  - Busca do Banco: `busca_empresa_detalhes_ler` (`0053:75-87`) e a busca salva
    enviada à tela (`app/fila/buscar/resultados.tsx:25,43`) devolvem os
    telefones da busca a quem a fez, sem olhar quem é o dono da empresa. Isso
    inclui empresas bloqueadas por repetição, que podem ser de outro vendedor.
- **Como o card chega à tela:** a Localizar usa `prospeccao_pessoal`, que
  remonta cada linha com uma lista fixa de chaves (`0060:283-287`) e tem tipo
  próprio (`EmpresaPessoal`, `src/lib/prospeccao-pessoal.ts:6`). O painel de
  atendimento passa por `resumoEmpresa()` (`src/lib/empresa-visual.ts:32-34`),
  que descarta campos que não nomeia. Os cards do Banco sem vínculo do vendedor
  vêm da busca salva (`detalhesSnapshot`), não de `empresa_resumos_base`.

## Objetivos

1. Um componente único, **Telefones da empresa**, com todos os números e, em
   cada um, os botões **Ligar**, **WhatsApp** e **Copiar**.
2. Esse componente em todo lugar onde o vendedor decide ligar: card da
   Prospecção (inclui resultados do Banco e entregas do Google), topo do painel
   de atendimento, linha do Meu dia, card da Carteira e painel de negociação do
   Funil.
3. Painel de atendimento com telefones, última nota e formulário visíveis
   juntos.
4. Formulário da Prospecção sem resultado pré-marcado.
5. Botão **Registrar e próxima** no painel de atendimento da Prospecção.
6. Selo **WhatsApp confirmado** para o vendedor quando o Google confirmou.

## Fora do escopo (fatias seguintes)

- Resultado por número (não existe, é de outra empresa, não atende).
- Resultado de WhatsApp no formulário ("mandei mensagem") e horário do retorno.
- "Não atendeu" voltar sozinho em X dias e contador de tentativas.
- O defeito do retorno apagado (registrar sem data limpava o retorno marcado).
  Já corrigido na `0063` (PR #99).
- Modo ligação, uma tela que mostra uma empresa por vez. O usuário quer depois
  desta fatia, e ela vai aproveitar o componente daqui.
- Registrar atendimento do Meu dia sem sair da página.
- Ordenar a Prospecção por prioridade e buscar empresa por telefone.
- Unificar as 4 telas de registro e o nome da empresa entre telas.
- Mostrar a descrição da atividade no lugar de "Não informado".
- Enviar mensagem de WhatsApp pelo CRM.

## O que esta fatia não pode fazer

- **Mostrar telefone de empresa de outro vendedor.** Resultados do Banco e
  listas do gestor misturam empresas com outros donos. Nos resumos, o telefone
  só sai do banco pela mesma regra do `empresa_detalhes_ler`: gestor, ou
  vendedor dono do vínculo. Para quem não pode ler, a lista vem vazia. Para os
  cards do Banco que vêm da busca salva, ver "Empresas de outro vendedor no
  Banco".
- **Criar outro caminho de gravação de atendimento.** "Registrar e próxima"
  grava pelo mesmo comando do "Registrar". A próxima empresa começa pelo mesmo
  comando do botão "Iniciar atendimento" do card, com a mesma chave idempotente
  e o mesmo `sessionStorage` (`app/fila/cartao.tsx`).
- **Quebrar rascunho, envio pendente ou guarda de saída** do painel
  (`painel.tsx`, `guarda-painel-edicao.ts`).
- **Mudar o destino do "Registrar"** decidido em
  `2026-11-03-simplificacao-fluxos-crm-design.md`: interesse ou retorno
  combinado abre o Funil, e sem interesse vai para o filtro Sem interesse. Só
  "Registrar e próxima" fica na Prospecção.

## Abordagens consideradas

1. **Melhorar as telas que já existem (escolhida).** Um componente de
   telefones reaproveitado em todas as telas, o painel de atendimento
   reorganizado e "Registrar e próxima". Pede uma migração para os resumos
   levarem os telefones, e toca várias telas. Resolve em todo lugar onde o
   vendedor liga.
2. **Modo ligação separado.** Uma tela nova, uma empresa por vez. É a mais
   rápida para uma tarde de discagem, mas vira a quinta tela de registro, e fora
   dela o número continua escondido. O usuário escolheu fazer depois, sobre o
   componente desta fatia.
3. **Só o painel de atendimento.** É a menor, sem migração, mas o Meu dia, a
   Carteira e o Funil continuam sem número à vista.

## Desenho

### 1. Dados (banco)

Migração `0064` com `docs/db/0064.md`. O `.sql` tem só a linha 1 de comentário,
como manda `src/server/db/migracoes/checar.ts`.

- `empresa_resumos_base` passa a devolver três campos novos:
  - `telefones`: a lista sem repetição, nesta ordem:
    1. o principal (`empresa.telefone`);
    2. os de `empresa_dados_cadastrais.telefones`;
    3. os das entregas do Google desse vendedor (`google_resultado.dados`,
       `telefone` e `telefones`, situação `entregue`), mais recentes primeiro.

    Só entram números de 10 ou 11 dígitos. *(Decisão do Claude: sem o item 3,
    o número que o Google confirmou some quando a empresa já existia.)*
  - `contatoNome`: `empresa.contato_nome`.
  - `whatsappConfirmado`: `google_resultado.dados->>'telefone'` da entrega
    desse vendedor mais recente em que `canais_verificados` contém
    `'whatsapp'`, ou, para entregas antigas, `lote_id` nulo e
    `dados->>'validado' = 'true'`. É a mesma regra de `entrega.tsx:73`. É
    `null` quando não há confirmação.
- Os três vêm vazios (`[]`, `null`, `null`) quando quem lê não é gestor nem o
  vendedor dono do vínculo. A regra fica dentro da função, não no TypeScript.
- Os campos novos precisam chegar até a tela por todos os caminhos:
  - `prospeccao_pessoal` (`0060:283-287`) inclui as três chaves, e
    `EmpresaPessoal` (`src/lib/prospeccao-pessoal.ts:6`) ganha os campos.
  - `resumoEmpresa()` (`src/lib/empresa-visual.ts:32-34`) copia os campos.
  - `ResumoEmpresa` (`src/lib/empresa-visual.ts:6`) ganha `telefones`,
    `contatoNome` e `whatsappConfirmado`.
  - `gestor_empresas_resumos_ler` e a listagem do gestor
    (`src/features/empresas/listagem.ts`) repassam os campos.
- `lerEmpresasAtendimento` (Meu dia e Carteira,
  `src/server/atendimento/consulta.ts`) passa a devolver `telefones` pela
  mesma regra de lista.
- A leitura de telefone do Funil (`lerTelefoneNegociacao`) passa a devolver a
  lista.

### 2. Componente Telefones da empresa

Fica em `src/components/crm/telefones-empresa.tsx` e entra na galeria do design
system (`app/design`).

```
Contato: Maria (se houver)
(11) 3333-4444        [Ligar] [WhatsApp] [Copiar]
(11) 98888-7777  ✓WA  [Ligar] [WhatsApp] [Copiar]
mais 2 números ▾
```

- **Ligar:** link `tel:+55<DDD><número>`. No celular, disca direto. No notebook,
  disca pelo celular da empresa se ele estiver pareado com o "Vincular ao
  Celular" do Windows (ver Operação).
- **WhatsApp:** link `https://wa.me/55<DDD><número>`, aberto em nova aba. No
  notebook abre o WhatsApp do computador ou o WhatsApp Web. No celular abre o
  app. Aparece em todo número, inclusive fixo, porque fixo pode ter WhatsApp
  Business.
- **Copiar:** copia o número formatado e confirma com "Copiado" por 2 segundos,
  com aviso para leitor de tela.
- **Selo ✓WA:** aparece no número igual a `whatsappConfirmado`.
- **Variantes:**
  - Compacta, para cards: mostra o principal e "mais N números", que abre a
    lista no próprio card.
  - Completa, para painéis: mostra todos os números.
- **Sem número:** mostra "Sem telefone cadastrado".
- **Toque:** alvos de pelo menos 44 px e o retorno de toque do design system
  (fatia `2026-12-02-retorno-de-toque`).
- O formato do número fica numa função pura testada (`src/lib`). Ela gera o
  texto, o `tel:` e o `wa.me`. `telefoneEmpresa` em `empresa-visual.ts` já
  formata o texto.

### 3. Onde o componente entra

| Tela | Onde | Variante |
|---|---|---|
| Prospecção, Localizar (`CardEmpresa`) | logo abaixo do nome e da situação | compacta |
| Banco, resultados da busca (usa o mesmo card), só empresas do próprio vendedor | idem | compacta |
| Google, entregas do vendedor (usa o mesmo card) | idem, com o selo | compacta |
| Empresas do gestor (usa o mesmo card) | idem | compacta |
| Painel de atendimento | topo, antes de tudo | completa |
| Meu dia, linha do retorno | entre a identidade e o próximo passo, com a última nota em uma linha | compacta |
| Carteira, card do cliente | junto do contato que já aparece | compacta |
| Funil, painel da negociação | onde hoje aparece o telefone único | completa |

O card perde espaço vertical com os números. Para compensar, "Atividade" sai do
card enquanto for sempre `null`, e volta quando a descrição existir (fora do
escopo). "Recebida em" e "Origem" continuam. *(Decisão do Claude.)*

### Empresas de outro vendedor no Banco (fica como está)

Nos resultados de uma busca do Banco, a empresa que já é de outro vendedor
(bloqueada por repetição) aparece no card com os dados da busca salva. Os
telefones dela estão nessa busca, que o próprio vendedor pagou. Hoje ele já
consegue vê-los em "Ver empresa" (`busca_empresa_detalhes_ler`, `0053:75-87`).

O usuário mandou a decisão para o backlog. Nesta fatia:
- os cards que vêm da busca salva (`detalhesSnapshot`) não ganham o componente
  de telefones, porque só recebem telefones os cards que passam pelos resumos;
- "Ver empresa" dessas empresas continua como hoje.

A pergunta vai para `docs/db/divida-tecnica.md`: o vendedor pode ver o
telefone de uma empresa que já é de outro vendedor? Gatilho: quando um
vendedor ligar para um cliente que outro já atende.

### 4. Painel de atendimento (Prospecção)

Ordem de cima para baixo:

1. Telefones da empresa (completa).
2. Última nota, se houver: a nota e o próximo passo do contato mais recente, em
   texto curto, com a data.
3. Formulário.
4. Histórico completo (`LinhaDoTempo`), como hoje.

O botão "Dados da empresa" continua para o resto dos dados.

### 5. Formulário sem resultado pré-marcado

Só na Prospecção, onde o formulário começa em "Não liguei". Ele passa a começar
sem escolha. "Registrar" e "Registrar e próxima" ficam desativados até o
vendedor escolher o que aconteceu, com o texto "Escolha o que aconteceu".

- A guarda de saída passa a comparar com o novo ponto de partida, sem escolha.
- Rascunhos salvos antes, que já trazem uma escolha, continuam como estão.
- O modo `somenteConfirmacao` (empresa ainda a contatar) não muda.

*(Decisão do Claude.)* Funil e Carteira continuam começando em
"acompanhamento". Ali o vendedor já está numa conversa em andamento, e mudar
mexe em duas guardas de saída a mais. Vai para a dívida como item da fatia 4,
junto com unificar as telas de registro.

### 6. Registrar e próxima

Só no painel de atendimento aberto a partir da lista de Localizar empresas
(rota interceptada `app/fila/localizar/@atendimento/(.)atendimento/[id]`). Fica
ao lado de "Registrar", no rodapé.

*(Decisão do Claude.)* O painel também abre por `AtendimentoNaLista`
(`app/fila/atendimento/na-lista.tsx`, usado pelas empresas recentes do Banco e
pelas entregas do Google) e por `busca-dialogo.tsx`. Ali "Registrar" continua
sozinho. Cada lugar tem lista e paginação próprias, e as empresas do Banco e do
Google também estão em Localizar (filtro de origem), que é onde o vendedor
trabalha a lista. O modo ligação resolve os outros pontos de entrada depois.

- **Próxima empresa:** é o card seguinte na página atual, na ordem em que o
  vendedor vê a lista, guardada no momento em que o painel abriu. Contam só
  cards cuja ação é "Iniciar atendimento" ou "Continuar atendimento". Os que
  vão para Funil, Carteira, Sem interesse ou estão indisponíveis são pulados.
- **Ao clicar:**
  1. Grava o atendimento pelo comando de sempre, com a mesma idempotência.
  2. Fica na Prospecção, qualquer que seja o resultado. Se o resultado levou a
     empresa ao Funil ou ao Sem interesse, mostra um aviso curto com link:
     "SANTA SECURITY foi para o Funil. Abrir".
  3. Abre a próxima. Se ela está "A contatar", roda o mesmo comando do botão
     "Iniciar atendimento" do card. Se está "Em atendimento", só abre.
- **Sem próxima na página:** o painel fecha e a lista mostra "Fim desta
  página" com o botão "Continuar".
  - "Continuar" relê a mesma página com os mesmos filtros. Empresas que saíram
    do filtro (por exemplo, sem interesse, ou iniciadas com o filtro "A
    contatar") deixam de ocupar lugar, e as seguintes sobem para esta página.
  - Se a página relida não tiver nenhum card de atendimento e houver página
    seguinte, vai para ela.
  - *(Decisão do Claude.)* Ir direto para a página seguinte pularia as
    empresas que subiram para a página atual sem o vendedor perceber, porque a
    lista é por data de entrada, 20 por página (`0060:296`).
- **Se o registro falhar:** não avança. O erro aparece como hoje e o rascunho
  fica.
- **Se o início da próxima falhar** (outra pessoa pegou, sem permissão): o
  registro anterior já está salvo. O painel fecha, a lista atualiza, e o erro
  aparece no card da próxima, como quando o vendedor clica nele.
- "Registrar" continua com o comportamento de hoje.

## Operação

`docs/operacao/ligar-pelo-notebook.md` explica como parear o celular da
empresa com o "Vincular ao Celular" do Windows, para o botão Ligar discar pelo
notebook. Sem o pareamento, o vendedor usa Copiar ou o WhatsApp.

## Testes (TDD, o teste falha primeiro)

- **Integração (banco):**
  - O resumo traz os telefones, o contato e o selo para o dono e para o gestor.
  - O resumo vem vazio para outro vendedor, por exemplo um resultado do Banco
    cujo dono é outro.
  - A lista não repete números e põe o principal primeiro.
  - `lerEmpresasAtendimento` e o Funil devolvem a lista.
- **Unitário:** formatação, `tel:` e `wa.me` para fixo (10 dígitos), celular
  (11), entrada inválida e lista vazia.
- **DOM:**
  - O componente nas duas variantes, inclusive Copiar com "Copiado" e o aviso
    acessível.
  - O formulário sem pré-seleção, com "Registrar" desativado.
  - A ordem do painel de atendimento.
- **E2E:**
  - "Registrar e próxima": salva, abre a próxima, pula cards que não são de
    atendimento, mostra o aviso de Funil e, no fim da página, "Continuar" relê a página.
  - O número aparece no Meu dia e na Carteira.

## Documentos que esta fatia fecha

- `docs/db/0064.md` (o porquê da migração).
- `docs/db/fundacao.md`, se a leitura de resumos mudar de forma.
- `docs/db/divida-tecnica.md`: as fatias seguintes como itens, e a tabela de
  verificação manual (ligar pelo celular, ligar pareado, WhatsApp no notebook e
  no celular, Copiar).
- `docs/design/design-system-atual.md`: o componente novo.
- `docs/operacao/ligar-pelo-notebook.md`.

## O que fica com quem constrói

- O nome exato dos campos e onde o aviso de Funil aparece na tela.
- Se "mais N números" abre no lugar ou numa lista suspensa, desde que fique no
  card.
- Como guardar a ordem da página para "Registrar e próxima", respeitando a
  idempotência e os rascunhos.
- O texto curto da última nota (corte e formato da data).

## Fatias seguintes (do mapa da conversa)

1. **Esta:** ligação rápida.
2. **Tentativas que não se perdem:** resultado por número, resultado de
   WhatsApp, horário do retorno, "não atendeu" volta sozinho, contador de
   tentativas.
3. **Lista com prioridade:** Prospecção aberta em "A contatar" e ordenada,
   último contato no card, Meu dia que separa atrasados e registra sem sair,
   Funil e Carteira por urgência, busca por telefone.
4. **Telas e nomes coerentes:** uma tela de registro e um nome por empresa, e a
   descrição da atividade.
5. **Modo ligação.**
