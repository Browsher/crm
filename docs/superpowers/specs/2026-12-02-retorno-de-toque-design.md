# Retorno de toque nos botões que navegam (prioridade 1)

Data: 02/12/2026. Base observada: `a2e7f2a` (main, PR #94).
Estado: revisado por um leitor independente; aguarda aprovação do usuário. Não
autoriza implementar antes dela.
Relacionado: branch `fix/prospeccao-lentidao` (tela de carregamento do Banco e do
Google e funções da Vercel em `fra1`). As duas mudanças são independentes: aquela
encurta a espera, esta mostra que a espera está acontecendo.

## Intenção

O vendedor usa o CRM no celular. Ao tocar em "Prospecção" no menu ou em
"Planejar buscas" e "Buscar novas empresas", nada muda na tela por um a dois
segundos, e ele conclui que o botão não clicou. Nas palavras do usuário: o botão
precisa parecer clicado, para a pessoa não imaginar que está parada naquela tela.

Sucesso é: todo toque responde no mesmo instante, e todo toque que espera o
servidor mostra, no próprio elemento tocado, que está carregando até a tela nova
aparecer.

## Por que acontece hoje (medido no código)

- `app/globals.css:41` desliga o realce de toque do celular em todo `a` e
  `button` (`-webkit-tap-highlight-color: transparent`), e nenhum botão ou link
  tem estado de pressionado. `grep ':active|active:'` em `app/` e `src/` só acha
  o cursor do card arrastável do Funil e o `data-active` das abas, que marca a aba
  selecionada. O desligamento entrou no redesenho (#55, `204a527`) sem motivo
  registrado.
- Os botões que navegam são `<Button asChild><Link>` e não sabem que estão
  esperando. Só `app/gestao` tinha `loading.tsx` no main.
- O menu do celular fecha no toque: o `<nav>` de `src/components/crm/shell.tsx`
  chama `setAberto(false)` no `onClick`. A tela antiga fica parada sem nenhum
  sinal.
- As 8 áreas (`carteira`, `empresas`, `fila`, `funil`, `gestao`, `meu-dia`,
  `usuarios`, `whatsapp`) chamam `exigir()` no `layout.tsx`, que consulta a
  sessão no banco. Pela documentação do Next 16, `loading.tsx` não cobre o que o
  layout espera; por isso trocar de área pelo menu nunca mostra tela de
  carregamento.
- O `aria-busy` que `app/fila/localizar/pessoal.tsx` já põe na lista durante a
  pesquisa não tem estilo nenhum (`grep aria-busy` em CSS: zero).

## Objetivos

1. Afundar no toque em todos os botões e links do design system.
2. Indicador de carregamento no próprio elemento tocado, nos 32 pontos da
   prioridade 1 listados abaixo.
3. Menu do celular aberto até a tela nova aparecer, com o item tocado girando.
4. Um componente do design system que as prioridades 2 e 3 só precisem usar.

## Fora do escopo

- Prioridades 2 (Meu dia, Carteira, Funil) e 3 (gestor, WhatsApp, acesso):
  fatias seguintes, com o mesmo componente.
- Padronizar os 20 botões de envio que já mostram pendente (login, usuários,
  Google, contato). Eles funcionam; uniformizar é outra fatia.
- Barra de progresso global. Avaliada e descartada (ver Abordagens).
- Remover componentes que nenhum arquivo importa: `FontesBusca`
  (`src/components/crm/fontes-busca.tsx`), `app/fila/localizar/formulario.tsx`
  e `app/fila/localizar/paginacao.tsx`. A tela `/fila/localizar` usa
  `pessoal.tsx`. Ficam registrados como achado; o inventário inicial os contava
  por busca no código, e a contagem caiu de 36 para 32 depois da revisão.
- Velocidade em si: é a branch `fix/prospeccao-lentidao`.

## O que seria fracasso mesmo funcionando

- Indicador girando quando a navegação não aconteceu (por exemplo, barrada pelo
  aviso de alterações não salvas). Mostrar "carregando" falso é pior que nada.
- Indicador que pisca em navegação instantânea (tela já pré-carregada).
- Menu que fica preso aberto quando a navegação termina sem trocar de endereço.
- Animação que ignora "reduzir movimento".

## Abordagens consideradas

| | Como | Troca | Decisão |
|---|---|---|---|
| A | Componente novo `BotaoLink`: aparência do `Button`, recebe `href`, traz o indicador. Substitui `<Button asChild><Link>` | Toca cerca de 20 arquivos; regra única, documentada na galeria, reaproveitada nas próximas fatias | **Escolhida pelo usuário** |
| B | Manter `Button asChild` + `Link` e pôr `<IndicadorPendente />` dentro de cada link | Menos abstração; repete o trecho em 36 lugares e é fácil esquecer em tela nova | Descartada |
| C | Barra de progresso no topo, ouvindo cliques em links | Não mexe nos botões; o retorno não fica no botão, e a barra não sabe quando a navegação foi barrada | Descartada: contraria o pedido |

Para o menu do celular, o usuário escolheu entre: (A) menu aberto até a tela
chegar, com o item girando; (B) menu fecha e a área mostra "Carregando…". Escolha
do usuário: **A**. B exigiria que o shell imitasse o carregamento de cada área e
desfizesse isso quando a navegação é barrada.

## Decisões

Marcadas como **usuário** (decididas na conversa) ou **proposta** (decisão do
autor, apresentada sem objeção ou registrada aqui para revisão).

### 1. Afundar no toque (proposta, sem objeção)

- Todo `.ui-button` e todo link do menu reage ao toque com `transform:
  scale(.97)` e o fundo do estado de hover, enquanto o dedo está apertando.
- Fica em `src/styles/ui.css` (botão) e `src/components/crm/shell.module.css`
  (menu). Não depende do servidor.
- `globals.css:41` continua sem o realce azul do navegador: o pressionado próprio
  substitui o realce.
- Com "reduzir movimento", a regra global já zera a transição; o pressionado
  aparece sem animação.
- Restrição: o Safari do iPhone só aplica `:active` em toque se a página tiver
  um ouvinte de `touchstart`. O construtor confirma no iPhone e, se preciso,
  registra um ouvinte passivo vazio no shell.

### 2. Indicador de carregamento (proposta, sem objeção)

- Ícone `LoaderCircle` do Lucide, 16 px, girando, à esquerda do rótulo; o rótulo
  continua visível. No menu, à direita do rótulo, como no mockup aprovado.
- Só aparece se a espera passar de cerca de 100 ms (atraso de animação a partir
  de opacidade zero, padrão da documentação do `useLinkStatus`).
- Com "reduzir movimento", o ícone aparece parado.
- Leitor de tela: enquanto pendente, o elemento anuncia "Carregando". O formato
  exato (texto oculto no link ou região `role="status"`) é do construtor, desde
  que o nome do link não perca o rótulo.
- Só aparece se a navegação começou. Conferido em
  `node_modules/next/dist/client/app-dir/link.js:306`: o `Link` não navega se o
  clique já foi cancelado (`e.defaultPrevented`), e então o `useLinkStatus` não
  fica pendente.

### 3. Componentes (usuário escolheu a abordagem A)

- `IndicadorPendente`: só o visual, recebe `pendente: boolean`. Serve para link e
  para botão de envio.
- `BotaoLink` (cliente, em `src/components/ui/`): mesmas props visuais do
  `Button` (`variant`, `size`, `className`) e as do `Link` usadas hoje nos pontos
  (`href`, `prefetch`, `scroll`, `replace`, `aria-current`, `onNavigate`).
  Renderiza `Button asChild` + `Link` e, dentro do `Link`, um filho que lê
  `useLinkStatus()` e passa `pendente` ao `IndicadorPendente`.
- `RegiaoPendente` (cliente): envolve uma lista e seus botões de página ou
  semana. Todo `BotaoLink` dentro dela avisa por contexto que está pendente, e a
  região marca `aria-busy`. É contexto, e não uma função passada por parâmetro,
  porque `entregas.tsx` e `entrega.tsx` são componentes de servidor e não podem
  receber função da página.
- Entram na galeria `/design`, seção "Botões e estados", com os estados
  pressionado e pendente.

### 4. Menu (usuário: opção A)

- Cada item do menu (lateral e celular) leva o indicador, à direita do rótulo.
- Celular: o toque não fecha mais o menu. O menu fecha quando a navegação termina
  (pendente volta a falso) ou quando o endereço muda, o que vier primeiro.
- Tocar no item cujo `href` é exatamente o endereço atual (`pathname`, sem a
  consulta) fecha o menu na hora: não há navegação para esperar (proposta). Não
  usar `aria-current`: no `shell.tsx` ele marca a área inteira, então
  "Prospecção" fica marcado em `/fila/google` e tocar nele lá volta ao hub, uma
  navegação real que precisa do indicador.
- Barra lateral recolhida (`.recolhido`, só o ícone visível): o ícone do item é
  trocado pelo indicador enquanto pendente (proposta).
- Se o toque no menu abrir o aviso de alterações não salvas e a pessoa escolher
  "Continuar editando", o menu fecha, como hoje (proposta).
- Fechar pelo X ou tocando fora continua funcionando a qualquer momento.
- Computador: a barra lateral não fecha; o item gira.
- Valem os três links do menu: a marca "CRM" (`/`), os itens da área e "Trocar
  senha".

### 5. Filtros, páginas e semanas (proposta, sem objeção)

- O botão tocado gira e a lista atual fica esmaecida até a nova chegar.
- Estilo único para `[aria-busy='true']` nas listas da prioridade 1 (opacidade
  reduzida, sem bloquear rolagem). Isso também faz aparecer o `aria-busy` que
  `pessoal.tsx` já usa.
- Paginação e semanas que forem `BotaoLink` ficam dentro de uma
  `RegiaoPendente` junto com a lista; as que já usam `useTransition`
  (`pessoal.tsx`) somam o pendente que já têm.

### 6. Formulários (proposta, sem objeção)

- "Localizar empresas" (`app/fila/central.tsx:17`) é hoje um `<form>` HTML comum e
  recarrega a página inteira. Passa a navegar dentro do app com `router.push`
  dentro de `useTransition`, e o botão mostra o indicador.
- O formulário real do Localizar é o de `pessoal.tsx`. Ele não tem botão de
  envio: pesquisa pelo Enter e pela troca de nicho, já dentro de `useTransition`
  e com `aria-busy` na lista. O retorno ali é a lista esmaecida pelo estilo do
  item 5.
- Molde: `app/fila/localizar/pessoal.tsx` (`const [pendente, iniciar] =
  useTransition()` e `iniciar(() => router.push(...))`), conforme a R-018.

### 7. Aviso de alterações não salvas no Google (usuário: fica como está)

- `app/fila/google/guarda-edicao.tsx` intercepta cliques em links (ouvinte em
  captura no `document`). Em "Descartar", `descartar()` fecha o aviso na hora
  (`setDestino(null)`) e, com a sentinela de histórico armada, navega depois
  pelo histórico (`retirar()`, `popstate` e então `router.push`); no caso
  "voltar", usa `history.go(-2)`. Nenhum desses caminhos passa pelo `Link`, então
  o `BotaoLink` não gira.
- Decisão do usuário: nesta fatia esse caminho fica sem indicador. O aviso fecha
  e a tela espera como hoje. A guarda não é alterada, porque também protege o
  assistente do Banco (`app/fila/buscar/assistente-ia.tsx`) e o risco de perder
  alterações sem aviso pesa mais que um segundo sem retorno visual.
- Registrar como pendência, com o gatilho: reclamação de espera sem retorno
  depois de "Descartar" (tipo: proxy de dor, erra para tarde).

## Os 32 pontos da prioridade 1

Inventário por script sobre o código em `a2e7f2a`; arquivo e linha daquela base.
Conferido depois que cada arquivo é importado por alguma tela.

Componentes compartilhados com outras telas mudam lá também, e isso é aceito
nesta fatia (proposta): `Cartao` (`app/fila/cartao.tsx`) aparece na ficha da
Carteira; `ResultadosBusca` em `/empresas/busca`; `ListaEntregas`,
`NavegacaoSemana` e `DetalheEntrega` em `/empresas/google`; o menu vale para
todas as áreas. A verificação manual inclui essas telas.

Menu (`src/components/crm/shell.tsx`): marca `/` (27), itens da área (33),
"Trocar senha" (35).

Hub da Prospecção (`app/fila/central.tsx`): "Localizar empresas" (formulário, 17),
"Planejar buscas" (21), "Buscar novas empresas" (22).

Banco de empresas: `app/fila/buscar/page.tsx:39` "Voltar às opções" e "Localizar
todas as empresas"; `empresas-recentes.tsx:30` "Ver busca", `:31` "Ver todas as
empresas"; `resultados.tsx:28` "Localizar minhas empresas".

Buscas no Google: `app/fila/google/page.tsx:19` "Ver planejamento", `:26` "Voltar
às opções", `:27` "Empresas recebidas", `:31` "Voltar ao planejamento", `:34`
"Consultar empresas do Google"; `planejamento.tsx:73` "Semana anterior" e
"Próxima semana"; `entregas.tsx:27` "Ver empresas e histórico", `:39` "Semana
anterior" e "Próxima semana"; `entrega.tsx:81` "Página anterior", `:83` "Próxima
página"; `[id]/page.tsx:22` "Voltar para empresas recebidas".

Localizar e atendimento: `app/fila/localizar/page.tsx:22` "Voltar às opções",
`:24` "Limpar filtros"; `pessoal.tsx:44` "Limpar filtros", `:78` "Página
anterior" e "Próxima página"; `app/fila/cartao.tsx:140` "Confirmar em Localizar empresas";
`app/fila/sem-interesse/page.tsx:19` "Limpar filtros";
`app/fila/atendimento/[id]/page.tsx:11` "Voltar para minhas empresas".

Fora da contagem por não navegarem dentro do app: os dois links do Google Drive
em `entrega.tsx:64` e `:66`.

## Verificação

- Teste de unidade (padrão `renderToStaticMarkup` do projeto): `IndicadorPendente`
  com `pendente` falso e verdadeiro; `BotaoLink` renderiza o link com `href`,
  variante e o espaço do indicador.
- Teste de comportamento do menu no molde de `src/components/crm/shell.dom.test.tsx`:
  tocar num item de outra área não fecha o menu; tocar no item atual fecha;
  mudança de endereço fecha.
- Catraca: teste que falha se algum arquivo da prioridade 1 voltar a ter
  `<Button asChild>` com `<Link>` dentro. Mesma ideia de `src/docs.test.ts`.
- Verificação manual em celular real, Android com Chrome e iPhone com Safari, com
  rede lenta simulada: afundar, indicador, menu aberto até a tela chegar, aviso de
  alterações não salvas, "reduzir movimento". Registrada na tabela de
  verificação manual da fatia.

## Documentos que a fatia fecha

- `docs/design/design-system-atual.md`: estados "pressionado" e "pendente" e o
  `BotaoLink` no inventário de componentes.
- Galeria `/design`: os mesmos estados.
- Achado do `FontesBusca` sem uso registrado onde o projeto guarda dívida.

## Deixado ao construtor

- Formato do anúncio para leitor de tela (item 2).
- Se o indicador reserva espaço ou alarga o botão ao aparecer, desde que não
  desloque vizinhos de forma perceptível no celular.
- Ordem dos commits, desde que cada um passe na CI.
