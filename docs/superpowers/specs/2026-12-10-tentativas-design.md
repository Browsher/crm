# Tentativas que não se perdem (fatia 2 da facilitação do vendedor)

Data: 10/12/2026. Base observada: `5bbb523` (main, PR #104).
Estado: aprovada pelo usuário em 10/12/2026, depois da revisão de um leitor
independente.
Relacionado: `docs/superpowers/specs/2026-12-07-ligacao-rapida-design.md`
(fatia 1, publicada em 10/12/2026 com a migração 0064). A lista das fatias
está em `docs/db/divida-tecnica.md`, na seção da facilitação do vendedor.

## Intenção

Para fechar uma venda, o vendedor liga muitas vezes para a mesma empresa e em
números diferentes. Hoje o CRM esquece quase tudo entre uma tentativa e outra:

- não guarda qual número foi usado nem se foi ligação ou WhatsApp;
- não deixa marcar que um número não existe ou é de outra empresa, então o
  próximo vendedor repete a mesma ligação perdida;
- o retorno é só um dia, sem hora;
- um "não atendeu" sem data some do radar: a empresa fica com o vendedor, mas
  não aparece no Meu dia, e ninguém o lembra de tentar de novo;
- ninguém sabe quantas vezes já tentou sem abrir o histórico e contar.

Sucesso é: nenhuma tentativa se perde. O número ruim fica riscado para quem
vier depois, cada número mostra como foram as tentativas nele, o "não atendeu"
volta sozinho para o Meu dia do vendedor, o retorno pode ter hora e o vendedor
vê de relance quantas tentativas já fez.

## Como é hoje (medido no código)

- **Registro do contato:** tabela `contato` (`db/migracoes/0017_contato.sql:3`).
  `proximo_passo_data` é `date`, sem hora. Não há coluna de telefone nem de
  canal. A única escrita é `atendimento_executar`, cuja definição mais recente
  está em `db/migracoes/0063_agenda_contato_sem_data.sql:3`. A lista de tipos
  aceitos está fixa na linha 44 dessa função e em `TIPOS_CONTATO`
  (`src/lib/atendimento.ts:1`). Só o vendedor dono do vínculo registra contato.
- **Agenda:** `empresa_vinculo.agenda_contato_id` aponta o contato que tem a
  tarefa aberta. Um contato sem data não mexe nesse ponteiro (0063). Assim, um
  "não atendeu" sem data não apaga um retorno combinado, mas também não cria
  lembrete nenhum.
- **Depois de cada tipo:** `nao_atendeu` e `nao_liguei` não fazem nada além de
  gravar o contato e marcar `iniciada_em`. A empresa fica "Em atendimento" com o
  vendedor e nunca volta sozinha. `DESFECHO_SUGERIDO` em
  `src/features/contato/tipos.ts:18` não tem mais consumidor; a antiga regra de
  devolver depois de 30 dias foi abandonada (`docs/db/0029.md:45`).
- **Meu dia** (`src/server/atendimento/consulta.ts:46-70`, `app/meu-dia/`):
  mostra só vínculos cujo contato da agenda tem data. A situação
  (atrasado, hoje ou futuro) é calculada só pelo dia, no fuso
  America/Sao_Paulo. A ordem é por dia e, dentro do dia, por nome.
- **Telefones:** `empresa_telefones_lista` (`0064:3`) junta o principal, os
  cadastrais e os das entregas do Google do vendedor. Guarda só dígitos, tira o
  55 e devolve uma lista de textos de 10 ou 11 dígitos. Nenhum número tem
  situação; o único atributo é o selo "WhatsApp confirmado"
  (`empresa_whatsapp_confirmado`, `0064:33`).
- **Histórico** (`src/features/contato/historico.ts:47`): junta contatos e
  vendas da empresa, de qualquer vendedor, com o nome do autor. Quem está com a
  empresa lê o histórico inteiro, e o gestor lê sempre
  (`ALTER POLICY contato_leitura`, `0052:10`).
- **Contador:** não existe em lugar nenhum.

## Objetivos

1. **Número riscado:** o vendedor marca um número como "não existe" ou "é de
   outra empresa". A marcação vale para todos e pode ser desfeita.
2. **Número usado em cada tentativa:** o contato guarda o número e o canal
   (ligação ou WhatsApp), e cada número mostra como foram as tentativas nele.
3. **Resultado de WhatsApp:** um resultado novo, "Mandei mensagem no WhatsApp".
4. **Hora do retorno:** opcional, ao lado da data.
5. **"Não atendeu" volta sozinho:** sem data marcada, a empresa aparece no Meu
   dia do próprio vendedor como "tentar de novo".
6. **Contador de tentativas:** no card da Prospecção e no painel de
   atendimento. Só informa.

## Fora do escopo

- **Devolver a empresa para a fila de todos** depois de X dias ou N tentativas.
  O usuário escolheu que o "não atendeu" volta para o próprio vendedor; a posse
  não muda nesta fatia.
- **O contador agir:** nada de sugerir "sem interesse" nem avisar o gestor
  depois de muitas tentativas. O usuário decidiu que ele só informa.
- **Feriados:** dia útil é segunda a sexta. Feriado conta como dia útil.
- **Painéis do gestor:** os números de atrasados de `/gestao` continuam
  contando como hoje (só pelo dia e só retornos combinados). O "tentar de novo"
  não entra neles nesta fatia; fica anotado em dívida.
- **Lista com prioridade, último contato no card, Meu dia separando atrasados,
  busca por telefone:** são a fatia 3.
- **Apagar ou corrigir números nas fontes** (Google, cadastro). A marcação nunca
  altera a origem do número.

## Não pode acontecer (anti-objetivos)

- Um "não atendeu" ou "mandei mensagem" apagar ou adiar um retorno combinado
  com o cliente. A regra da 0063 continua valendo.
- Marcar número inflar os números de contato: "contatos hoje" do gestor, o
  contador de tentativas e a última atividade não podem contar marcações.
- O vendedor perder a tela que está preenchendo porque alguém marcou um número
  da mesma empresa: marcar número não muda a versão do vínculo.
- Um vendedor ver número, marcação ou tentativa de empresa que não é dele. As
  regras de leitura são as mesmas do histórico e dos telefones da 0064.

## Caminhos considerados

1. **Registros separados (escolhido pelo usuário).**
   - O contato ganha número usado, canal e hora, todos opcionais.
   - As marcações de número ficam num registro próprio, uma linha por evento
     (marcou ou desfez). O histórico junta essas linhas com os contatos.
   - O retorno automático é calculado na leitura, sem gravar data.

   Prós: contadores e Meu dia não confundem marcação com contato. Mudar o prazo
   depois é trocar um número, sem consertar dados. As empresas esquecidas hoje,
   com "não atendeu" sem data, reaparecem sozinhas.
   Contra: duas coisas novas no banco, e o histórico junta duas fontes.
2. **Tudo vira contato.** Marcar número seria registrar um contato de tipo novo,
   e o retorno automático seria gravado como data no momento do "não atendeu".
   É uma estrutura só, mas a marcação passaria a contar como contato em todo
   lugar, mudar o prazo só valeria para registros novos, e as empresas já
   esquecidas continuariam esquecidas.

O usuário viu os dois lado a lado num esboço e escolheu o caminho 1.

**Efeito avisado e aceito:** no dia em que a fatia entrar, todas as empresas
hoje esquecidas com "não atendeu" sem data aparecem de uma vez no Meu dia como
"tentar de novo", a maioria como atrasada. É o objetivo, mas pode ser uma lista
grande no primeiro dia.

## O que foi decidido

### 1. Número riscado

- **Motivos:** "Não existe" e "É de outra empresa".
- **Quem marca e desfaz:** o vendedor que está com a empresa e o gestor, as
  mesmas pessoas que hoje veem os telefones dela. *(Decisão minha: o gestor
  também cuida da qualidade dos dados. O usuário disse que "qualquer vendedor
  que veja a empresa" pode desfazer; hoje só quem está com ela a vê.)*
- **Vale para todos:** a marcação fica na empresa, não no vendedor. Quem
  receber a empresa depois já vê o número riscado.
- **Onde aparece:**
  - Na variante completa da lista de telefones (painel de atendimento e modal do
    Funil), o número riscado vai para o fim da lista, sem os botões Ligar,
    WhatsApp e Copiar. Ao lado aparecem o motivo, quem marcou, a data e o botão
    "Desfazer" para quem pode desfazer.
  - Na variante compacta (card, Meu dia, Carteira), o número riscado não
    aparece. Se todos estiverem riscados, aparece o mesmo vazio de "sem
    telefone". *(Decisão minha: o card é para ligar rápido, e número riscado ali
    só ocupa espaço.)*
- **Histórico:** cada marcação e cada desfazer vira uma linha no histórico da
  empresa, na ordem de data, por exemplo "(11) 99999-0001 marcado como 'não
  existe' por Ana" e "(11) 99999-0001 voltou a valer, por João". Essas linhas
  não são contatos: não contam como tentativa nem como "último contato".
- **Como se identifica o número:** pelos dígitos já normalizados da 0064 (10 ou
  11 dígitos, sem 55). A situação atual de um número é o último evento dele
  naquela empresa.
- **Não muda a versão do vínculo:** marcar ou desfazer não invalida o
  formulário aberto (ver anti-objetivos).

### 2. Número e canal de cada tentativa

- O contato ganha `telefone` (dígitos, 10 ou 11) e `canal` (`ligacao` ou
  `whatsapp`), os dois opcionais. Contatos antigos ficam sem eles.
- **Preenchimento automático:** quando o vendedor toca em Ligar ou WhatsApp num
  número do painel de atendimento, o formulário passa a mostrar "Número usado:
  (11) 98765-1201 · ligação" (ou "· WhatsApp"). O vendedor pode trocar o número
  entre os não riscados da empresa ou escolher "Não informar".
- O formulário do Funil e o da Carteira têm o mesmo campo de número, sem
  preenchimento automático e sem escolha de canal. Ali o canal fica vazio,
  exceto em "Mandei mensagem no WhatsApp", que é sempre `whatsapp`.
  *(Decisão minha: um controle só; o canal só é certo quando vem do clique ou
  do próprio resultado.)*
- **O banco confere só o formato do número**, não se ele está na lista atual da
  empresa nem se está riscado. Se alguém riscar o número com o formulário
  aberto, o registro ainda entra. *(Decisão minha, pelo anti-objetivo de não
  perder o formulário. Número fora da lista não aparece no resumo por número,
  porque o resumo só existe para os números da lista.)*
- **Situação por número:** na variante completa, cada número não riscado mostra
  um resumo das tentativas feitas nele, por qualquer vendedor:
  - "2× sem resposta · última 09/12" quando as tentativas desde a última
    conversa nele foram "não atendeu" ou "mandei mensagem";
  - "falou em 09/12" quando a tentativa mais recente nele foi uma conversa
    (pediu retorno, sem interesse, interessado ou acompanhamento);
  - nada, quando ninguém registrou tentativa nele.

  *(Decisão minha: é o "não atende" por número que o usuário listou, sem exigir
  que o vendedor marque nada à parte; sai sozinho das tentativas.)*
- O histórico mostra o número usado em cada contato que o tiver, por exemplo
  "Liguei, não falei com ninguém · (11) 98765-1201".

### 3. Resultado "Mandei mensagem no WhatsApp"

- Tipo novo de contato, `mensagem_enviada`, com o rótulo "Mandei mensagem no
  WhatsApp". Fica logo depois de "Liguei, não falei com ninguém" na lista de
  resultados.
- O canal desse tipo é sempre `whatsapp`.
- Como no "não atendeu", o próximo passo é opcional e a empresa continua com o
  vendedor.
- Conta como tentativa e como contato nos números do gestor, como qualquer
  contato que não seja "Não liguei".

### 4. Hora do retorno

- O contato ganha `proximo_passo_hora`, opcional, que só existe junto com a
  data. No formulário é um campo de hora ao lado da data, que só se preenche
  quando há data.
- Onde a data do próximo passo aparece (Meu dia, histórico, Carteira, Funil), a
  hora aparece junto quando existe: "12/12 às 15:00".
- **Meu dia:**
  - Dentro do mesmo dia, retornos com hora vêm primeiro, por hora, e os sem
    hora depois, por nome.
  - Retorno de hoje com hora já passada é atrasado. Sem hora, vale a regra de
    hoje: atrasado só a partir do dia seguinte.
  - O relógio é o de São Paulo, como a data já é.

### 5. "Não atendeu" volta sozinho

- **Quando:** o vínculo não está arquivado, não tem retorno combinado
  (`agenda_contato_id` vazio), a empresa não é cliente
  (`empresa_cliente`), e a tentativa mais recente na empresa, de qualquer
  autor e sem contar "Não liguei", é "não atendeu" ou "mandei mensagem".
  *(Decisões minhas, depois da revisão:*
  - *Cliente fica de fora porque venda não gera contato: um cliente que
    comprou depois de um "não atendeu" apareceria como "tentar de novo".
    Empresa em negociação entra, porque um "interessado" sem data seguido de
    "não atendeu" é justamente a tentativa que não pode se perder.*
  - *"De qualquer autor" porque o vínculo nunca troca de vendedor (nenhuma
    migração muda `empresa_vinculo.vendedor_id`). Para dados novos dá no
    mesmo que "do vendedor atual", e os contatos antigos, com autor vazio ou
    de outra pessoa, também contam. Sem isso, as empresas esquecidas de hoje,
    que são o alvo, poderiam não voltar.)*
- **Data:** a data dessa tentativa, em São Paulo, somada a **2 dias úteis**
  para "não atendeu" e **1 dia útil** para "mandei mensagem". Dia útil é
  segunda a sexta. Exemplo: "não atendeu" na sexta volta na terça.
- **Como aparece:** no Meu dia, com o rótulo "tentar de novo", para o vendedor
  distinguir de um retorno combinado com o cliente. Segue as mesmas regras de
  atrasado, hoje e próximos, e entra nos mesmos filtros. Não tem hora. No lugar
  do texto do próximo passo, mostra o resultado da última tentativa, por
  exemplo "Não atendeu em 09/12".
- **Só no Meu dia:** a Carteira e a lista da Prospecção usam os mesmos campos
  de situação do retorno (`situacaoRetorno`, `vencido`) e não mudam nesta
  fatia. O "tentar de novo" chega ao Meu dia por um campo próprio, sem alterar
  esses dois. *(Decisão minha: o usuário pediu o lembrete no Meu dia; a
  Prospecção ordenada por urgência é a fatia 3.)*
- **Retorno combinado vale mais:** se existe retorno combinado, mesmo atrasado,
  o Meu dia mostra só ele. Um "não atendeu" depois dele não o substitui
  (regra da 0063, mantida).
- **Data marcada vale mais:** se o vendedor marcar data ao registrar o "não
  atendeu", vale a data dele, como hoje.
- **Calculado na leitura:** nada é gravado. Mudar o prazo depois é trocar um
  número num lugar só, e vale para todas as empresas, inclusive as antigas.
- **Aviso no formulário:** com "não atendeu" ou "mandei mensagem" escolhido e
  sem data, o formulário avisa "Sem data, volta no seu Meu dia em 12/12 para
  tentar de novo." Se houver retorno combinado, avisa "Seu retorno de 15/12
  continua marcado." *(Decisão minha: o vendedor precisa saber o que vai
  acontecer antes de registrar.)*

### 6. Contador de tentativas

- **O que conta:** os contatos registrados na empresa, de qualquer autor, menos
  os "Não liguei". Marcações de número não contam. *(Decisão minha: na conversa
  falei em "desde que o vendedor começou a atender". Como o vínculo nunca troca
  de vendedor, é a mesma conta para dados novos; contar todos evita números
  estranhos nos contatos antigos, cujo autor pode estar vazio. O filtro é o
  mesmo do "tentar de novo".)*
- **Onde aparece:**
  - no card da Prospecção, quando é 1 ou mais;
  - no painel de atendimento, ao lado do nome da empresa.
- **Texto:** "3 tentativas" (e "1 tentativa"). *(Decisão minha: no esboço
  aparecia "4ª tentativa", mas o número que o sistema sabe é o das tentativas
  já feitas; "4ª" seria um palpite sobre a próxima.)*
- **Só informa:** não muda cor, ordem nem nada mais a partir de um número.
- Segue as regras de leitura dos telefones da 0064: só o vendedor que está com
  a empresa e o gestor veem.

## Restrições

- **A autoridade é do banco.** Validação dos campos novos, permissão de marcar
  número, a regra do "tentar de novo" e o contador ficam no banco (funções
  definidoras e RLS), não no TypeScript. O retorno automático e o contador são
  calculados num lugar só no banco, usado pelo Meu dia, pelo card e pelo
  painel.
- **Migração nova** em `db/migracoes/` com `docs/db/NNNN.md`. O número é o
  próximo livre na main no momento de implementar (hoje seria 0065). Conferir
  antes de criar, porque há outras sessões abrindo branches neste repositório.
- **Ordem de publicação:** aplicar a migração antes de publicar o código, como
  na 0064. O código deve tolerar o banco antigo enquanto isso, do mesmo jeito
  que a fatia 1 tolerou a ausência de `telefones`.
- **Validação dos campos novos do contato:** telefone com 10 ou 11 dígitos ou
  vazio; canal `ligacao`, `whatsapp` ou vazio; `mensagem_enviada` sempre com
  canal `whatsapp`; hora só com data, no formato HH:MM e válida. Fora disso, o
  contato é recusado com `dados_invalidos`, como as outras validações da 0063.
- **`TIPOS_CONTATO`** muda em `src/lib/atendimento.ts` e na lista fixa de
  `atendimento_executar`. Todo `Record<TipoContato, …>` e toda lista de tipos em
  SQL (relatórios, gestão, Funil) precisa ser revista.
- **Fronteira de pastas:** `features/` não importa de outra `features/`. O
  componente de telefones está em `src/components/crm` e o formulário em
  `src/features/contato`. A ligação "cliquei em Ligar, o formulário sabe o
  número" é feita em `app/fila/`, que pode usar os dois.
- **TDD:** teste falhando antes de cada mudança, com testes de integração no
  banco para as regras novas (validação, permissão de marcar, tentar de novo,
  contador, precedência do retorno combinado, dias úteis).
- **Privacidade:** os testes de privacidade da 0064 (telefones mascarados para
  quem não está com a empresa) ganham os casos novos: marcações, número usado
  no histórico e contador.

## O que fica com quem constrói

- Nome e forma da tabela de marcações e das funções de marcar e desfazer.
- Se o retorno automático e o contador saem de uma função, de uma view ou de
  colunas a mais nos resumos que a 0064 já recriou.
- Como o clique em Ligar ou WhatsApp chega ao formulário (estado no painel,
  evento do componente ou outro meio dentro de `app/fila/`).
- O desenho do menu de marcar número e do campo "Número usado", seguindo o
  sistema de design e a galeria em `app/design/galeria.tsx`.
- Como o rascunho do formulário guarda os campos novos e como a guarda de saída
  os compara.

## Documentos que esta fatia fecha

- `docs/db/NNNN.md` da migração nova.
- `docs/db/fundacao.md`, se a forma de falar com o banco mudar.
- `docs/db/divida-tecnica.md`: fatia 2 marcada como feita; "tentar de novo" nos
  painéis do gestor e feriados anotados como dívida; tabela de verificação
  manual desta fatia.
- `docs/operacao/ligar-pelo-notebook.md`, com o número usado e o riscado.
