# Categorias no assistente do Banco de empresas

## Por quê

No "Sugerir filtros com IA" do Banco de empresas, o vendedor escolhe hoje um de
40 SKUs. Muitos são quase o mesmo produto para quem compra: dez câmeras Wi-Fi,
três cartões SD, duas garrafas pet. Ele se perde entre opções parecidas, e cada
escolha leva a uma chamada à IA, mesmo quando o catálogo já sabe a resposta.

Esta entrega troca o produto por **categoria**, deixa o vendedor dizer **que
tipo de empresa** quer buscar e mostra os **CNAEs direto do catálogo**, sem IA.
A IA passa a ser só refinamento, dentro de Refinar busca.

## Objetivos

- O vendedor escolhe uma de 20 categorias, não um de 40 SKUs.
- Depois escolhe o tipo de empresa: Lojas, Distribuidores ou Serviços.
- Vê uma lista de CNAEs daquele tipo, ordenada pelo número de produtos da
  categoria que usam cada CNAE, com teto de 8, e aplica no formulário.
- Nada disso chama a IA. "Gerar sugestões" só existe dentro de Refinar busca.

## Fora desta entrega

- Planejamento do Google: continua escolhendo produto, como hoje.
- Importar o catálogo da planilha (`catalogo.xlsx`). O catálogo do CRM segue
  copiado à mão.
- Ensinar a IA sobre os produtos (preço, ficha técnica, pontos fortes e
  fracos) e escolher produto específico em Refinar. Fica para outra conversa.
- Esconder ou mover para "avançado" o campo Naturezas jurídicas do formulário.
  O vendedor não usa, e CNAE de comércio com situação ativa já deixa de fora
  associações e órgãos públicos. Ajuste à parte.
- Corrigir a ficha da IC-A35 (a planilha diz 9 MP, o CRM diz 4 MP). É uma
  correção à parte.

## O que seria fracasso, mesmo funcionando

- Uma chamada à IA a cada categoria escolhida.
- Um produto cujos compradores somem dentro da categoria dele.
- O assistente do Google mudar de comportamento.

## Abordagens consideradas

- **Categoria calculada sozinha pelo código.** Agrupa sem manutenção, mas o
  nome fica preso ao conjunto de CNAEs: mudou um CNAE, a categoria muda ou se
  divide sem ninguém perceber.
- **Lista escrita no catálogo, conferida por teste (escolhida).** Nomes
  estáveis e mudança visível no PR. Produto novo exige uma linha, e o teste
  avisa se ela faltar ou se quebrar a regra.
- **Categorias no banco de dados.** O catálogo e os CNAEs moram no código hoje.
  Seria migração e permissão para 20 nomes.

## Regra de categoria

Dois produtos ficam na mesma categoria quando:

1. têm o mesmo conjunto de CNAEs **prioritários** (os que valem sem refinar,
   vindos de `perfisBancoDoProduto` sem `expansao`); e
2. dividem pelo menos **2/3** de todos os CNAEs, prioritários e expansão
   (interseção sobre união, comparando cada par da categoria).

O item 2 existe porque, com só o item 1, um produto pode ser **engolido**: seus
compradores próprios ficam em minoria na categoria e caem para o fim da lista.
Medido no catálogo de hoje, isso separa minicâmeras espiãs de projetores (2 de
10 CNAEs em comum) e bomba de ar de organizador para carro (3 de 7). Os demais
pares ficam acima de 0,85, longe do limite.

## As 20 categorias

| id | Nome | SKUs |
|---|---|---|
| cameras | Câmeras de segurança | ES-P9, ES-S6, IC-8177, IC-A31B, IC-A35, IC-A38, IC-A58, IC-A6-5V, IC-A8, IC-A8-5V, IC-Q10 |
| cartoes | Cartões de memória | 128GB-V, 32GB-V, 64GB-V |
| perifericos | Periféricos de informática | MN-TEC, QS-011 |
| pet | Produtos pet | QS-023, QS-023-1, QS-026 |
| cozinha | Utensílios de cozinha | QS-001, QS-009 |
| eletroportateis | Eletroportáteis de casa | QS-031, QS-032 |
| minicameras | Minicâmeras espiãs | QS-C-001, QS-C-002, QS-C-003 |
| projetores | Projetores | QS-T-001, QS-T-002 |
| bomba-ar | Bomba de ar portátil | QS-025 |
| organizador-carro | Organizador para carro | QS-028 |
| tv-box | TV Box | NTV |
| cabo-extensor | Cabo extensor para câmera | QS-003 |
| soprador | Mini soprador | QS-004 |
| mangueira | Adaptador de mangueira | QS-007 |
| vinho | Abridor de vinho | QS-008 |
| suporte-celular | Suporte para celular | QS-010 |
| esterilizador | Esterilizador de escova | QS-019 |
| selador | Selador térmico | QS-027 |
| massageador | Massageador | QS-030 |
| quebra-cabeca | Bola quebra-cabeça | QS-B-003 |

A lista mora em `src/lib/`, ao lado de `assistente-ia-cnaes-banco.ts`, no
formato `{ id, nome, skus }`. Um teste garante:

- todo SKU publicável está em exatamente uma categoria, e nenhuma fica vazia;
- todos os SKUs de uma categoria têm os mesmos prioritários;
- todo par de SKUs de uma categoria divide pelo menos 2/3 dos CNAEs.

Quando alguém muda um CNAE ou inclui produto e quebra a regra, o teste diz qual
SKU saiu da linha e com qual vizinho.

## Tipo de empresa

O tipo vem do próprio CNAE, sem cadastro novo, nesta ordem:

- **Distribuidores**: divisão 46, ou descrição oficial do IBGE com "atacado"
  (pega o 4530701, atacado de peças automotivas, que está na divisão 45);
- **Lojas**: divisões 45 e 47 (varejo, incluindo lojas de variedades e
  magazines, cuja descrição não diz "varejista");
- **Serviços**: todo o resto (instalação, monitoramento, assistências,
  provedores, clínicas, banho e tosa).

Conferido contra os 51 CNAEs do catálogo de hoje: a divisão sozinha só erra o
4530701.

Escolha única. Só aparecem os tipos que têm CNAE na categoria. Se houver um
tipo só, ele já vem marcado. Senão, nenhum vem marcado e a lista de CNAEs
aparece depois da escolha.

## Lista de CNAEs

```
Categoria         [ Câmeras de segurança · 11 produtos ▾ ]
Tipo de empresa   ( ) Lojas   (•) Distribuidores   ( ) Serviços

CNAEs para distribuidores                          produtos
 [x] 4649401 Atacado de equip. elétricos domésticos   11 de 11
 [ ] 4649402 Atacado de eletrônicos domésticos        11 de 11
 ...
 (até 8)

Regiões ...
▸ Refinar busca                              [ Aplicar filtros ]
```

- Fonte: os CNAEs de `perfisBancoDoProduto` de cada SKU da categoria,
  prioritários e expansão, filtrados pelo tipo.
- Ordem: número de produtos da categoria que usam o CNAE, do maior para o
  menor; no empate, prioritário antes de expansão; depois o código.
- Teto: 8 CNAEs. Hoje nenhum tipo de nenhuma categoria passa de 7, então o teto
  é proteção para o catálogo crescer, não corte.
- Lojas de games (4763601) nos Projetores: hoje só aparece com especialidade
  Games, porque o select Público-alvo filtrava. Sem o select, entra na lista de
  Lojas como qualquer CNAE de expansão (2 de 2 produtos, depois dos
  prioritários), com o motivo de hoje. A especialidade não filtra a lista.
- Cada linha mostra código, descrição oficial do IBGE (a mesma que o servidor
  já confirma) e "N de M produtos".
- Caixas de marcar; só o primeiro vem marcado.
- **Aplicar filtros** grava os códigos marcados em `cnaes` (CNAEs principais)
  do rascunho, com o mesmo aviso de substituição de hoje. As regiões editadas
  no painel seguem sendo aplicadas como hoje.

## Refinar busca (IA)

Abrir Refinar busca é o vendedor escolhendo usar a IA. A seção tem duas partes:

```
▾ Refinar busca com IA
   Você define
     Contato disponível   [ Telefone ou celular ▾ ]
     Quantidade           [ 20 ]  de 1 a 100, dentro do seu limite de hoje
   A IA sugere a partir de
     Especialidade        [ Qualquer ▾ ]
     Detalhes             [ ...                       ]
                                    [ ✦ Gerar sugestões ]
```

- **Você define**: contato disponível e quantidade de empresas são obrigação
  do vendedor. Vêm com os valores atuais do formulário (contato
  `telefoneoucelular` por padrão; quantidade com o mesmo limite do formulário,
  de 1 a 100 dentro do restante do dia). São obrigatórios: sem eles, Gerar
  sugestões não roda. No Aplicar, vão para os mesmos campos do formulário
  ("Contatos e qualidade" e "Resultados e dados retornados").
- **A IA sugere a partir de**: Especialidade (união das especialidades dos
  produtos da categoria) e Detalhes da busca.
- O select **Público-alvo** sai: o tipo de empresa e a lista de CNAEs ocupam
  esse papel fora da IA.
- Sem tipo escolhido, Gerar sugestões fica indisponível, com a orientação
  "Escolha o tipo de empresa".

### O que a IA recebe

A categoria, com nome, ficha e SKU de cada produto; o tipo de empresa; os CNAEs
do catálogo daquele tipo como perfis; a especialidade; os detalhes; as regiões.
A especialidade vai como contexto e não remove perfis: com a união da
categoria, filtrar por ela tiraria CNAE prioritário (Câmeras, Distribuidores e
Monitoramento perderia o 4649401). A entrada do assistente ganha a forma
`produto: { categoria: id }`, validada no servidor contra a lista.

### O que a IA preenche

| Campo da busca | Quem preenche |
|---|---|
| CNAEs principais | lista do catálogo, ou a IA no Refinar |
| CNAEs secundários, palavras-chave | IA no Refinar |
| Porte e MEI, regime tributário, matriz ou filial, abertura nos últimos N dias | IA no Refinar, revisável como hoje |
| Regiões | vendedor, no painel |
| Capital mínimo e máximo | vendedor, na revisão, como hoje |
| Contato disponível, quantidade | vendedor, em "Você define" ou no formulário |
| Situação, DDDs, natureza jurídica, sócios, sem email de contador | vendedor, só no formulário |

**Contato sai da IA**: some do esquema de resposta, das instruções, da revisão
do perfil de empresa e de `prepararAplicacaoSugestaoBanco`.

### Aplicar com sugestão da IA

Quando há sugestões da IA, **Aplicar filtros aplica a sugestão escolhida
inteira**: CNAEs, CNAEs secundários, palavras-chave e os campos do perfil de
empresa marcados na revisão, mais contato e quantidade de "Você define". As
caixas da lista do catálogo não entram nessa aplicação. Sem sugestão, valem as
caixas. Trocar categoria ou tipo descarta as sugestões. A revisão, o aviso de
substituição e a resposta de reserva do catálogo quando a IA falha seguem
iguais às de hoje.

## Decisões do usuário

- Categorias pelos CNAEs prioritários, separando quem é engolido.
- Fluxo: categoria, depois tipo de empresa, depois lista de CNAEs ordenada por
  quantidade de produtos, com teto.
- IA só em Refinar busca.
- Só no Banco de empresas.
- Por enquanto, sem ensinar a IA sobre os produtos.
- Contato e quantidade são do vendedor: a IA não sugere; ao usar a IA, aparecem
  como campos obrigatórios em "Você define".
- Com sugestão da IA, Aplicar usa a sugestão inteira.

## Escolhas minhas, para conferir

- Os nomes das 20 categorias.
- Limite de 2/3 na regra de engolido.
- Tipo derivado da divisão do CNAE, com "atacado" na descrição contando como
  distribuidor.
- Especialidade só como contexto para a IA; não filtra perfis nem a lista.
- Lojas de games entra sempre na lista dos Projetores.
- Teto de 8 e só o primeiro CNAE marcado.
- Sair o select Público-alvo do Refinar.

## Deixado para quem constrói

- Se o painel do Banco vira um componente próprio ou se `AssistenteIaBusca`
  ganha um modo novo. A condição é o Google seguir igual, com os testes dele
  passando sem mudança.
- Como a busca de categoria aparece (lista simples ou busca por nome/SKU que
  resolve para a categoria). Achar uma categoria digitando o nome de um
  produto dela é bem-vindo.
- O texto das instruções da IA para o caso de categoria.

## Testes

TDD, vermelho antes:

- regra e cobertura das categorias (unitário, sobre o catálogo real);
- tipo de empresa e ordem e teto da lista (unitário);
- servidor: entrada por categoria aceita, categoria inexistente recusada,
  perfis filtrados pelo tipo;
- painel (DOM): escolher categoria e tipo não chama a ação; Aplicar grava os
  CNAEs marcados; Gerar sugestões só dentro de Refinar e só com contato e
  quantidade preenchidos; com sugestão escolhida, Aplicar usa a sugestão e
  leva contato e quantidade ao formulário;
- IA: o esquema de resposta e a aplicação não aceitam mais contato;
- e2e do Banco ajustado ao fluxo novo; e2e do Google sem mudança.
