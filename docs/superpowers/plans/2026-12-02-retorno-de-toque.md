# Retorno de toque (prioridade 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Todo toque em botão ou link responde na hora, e os 32 pontos da prioridade 1 mostram no próprio elemento que a tela nova está carregando.

**Architecture:** Três peças no design system (`IndicadorPendente`, visual puro; `BotaoLink`, que junta `Button` + `Link` + `useLinkStatus`; `RegiaoPendente`, que esmaece uma lista enquanto um `BotaoLink` dentro dela espera). O menu do shell usa o mesmo indicador e só fecha no celular quando a navegação termina. CSS global dá o "afundar" a todo botão e link do menu.

**Tech Stack:** Next.js 16.4.1 (App Router, `useLinkStatus` de `next/link`), React 19, TypeScript, Tailwind, Lucide, Vitest (`renderToStaticMarkup` e `// @vitest-environment jsdom`).

**Spec:** `docs/superpowers/specs/2026-12-02-retorno-de-toque-design.md`

## Global Constraints

- TDD: teste falhando primeiro, sempre (`CLAUDE.md`). Rodar e ver o vermelho antes de implementar.
- TypeScript sem ponto e vírgula, aspas simples (`PREFERENCIAS.md`).
- Textos de interface sem travessão; "Carregando" é o texto anunciado ao leitor de tela.
- Indicador: ícone `LoaderCircle` do Lucide, 16 px; aparece após cerca de 100 ms; parado com `prefers-reduced-motion: reduce`.
- Afundar: `transform: scale(.97)` enquanto pressionado.
- `features/` não importa de outra `features/`; os componentes novos ficam em `src/components/ui/`.
- Antes de escrever arquivo novo em `app/`, ler o vizinho que já faz aquilo (R-018). Molde de transição: `app/fila/localizar/pessoal.tsx` (`const [pendente, iniciar] = useTransition()`).
- Não alterar `app/fila/google/guarda-edicao.tsx` (decisão do usuário, item 7 da spec).
- Comando de teste de um arquivo: `npx vitest run --project unitario <arquivo>`.

## Review Focus

1. Navegação instantânea (rota já pré-carregada): o indicador não deve piscar. Coberto pelo atraso de 100 ms em CSS; conferir na verificação manual (Task 7).
2. Toque no item do menu cuja área já está aberta, mas em outra tela (Prospecção dentro de `/fila/google`): o menu fica aberto e gira, porque há navegação real. Teste na Task 3.
3. Navegação que termina sem trocar de endereço (erro, mesma URL): o menu do celular não pode ficar preso aberto. Teste na Task 3 (pendente volta a falso, menu fecha).
4. Clique barrado por outro código (`preventDefault` antes do `Link`): nada gira. Teste na Task 2.
5. "Reduzir movimento" ligado: ícone aparece parado, sem sumir. Teste de contrato de CSS na Task 1.

---

## Pré-requisito

Árvore limpa e branch `feat/retorno-de-toque` criada a partir de `origin/main`, com a spec e este plano no primeiro commit (`docs: spec e plano do retorno de toque`).

### Task 1: Afundar no toque e estilos dos estados

**Files:**
- Modify: `src/components/ui/button.tsx` (classe base do `cva`)
- Modify: `src/styles/ui.css` (fim do arquivo, antes do bloco de `prefers-reduced-motion`)
- Modify: `src/components/crm/shell.module.css` (regras de `nav a`)
- Test: `src/styles/estados.test.ts`

**Interfaces:**
- Produces: seletores `[data-slot='indicador-pendente']`, `[data-pendente='true']` e `[data-regiao-pendente][aria-busy='true']`, usados pelas Tasks 2 e 3.

- [ ] **Step 1: Write the failing test** `src/styles/estados.test.ts`, lendo os arquivos com `readFileSync` (mesma ideia de `src/docs.test.ts`):
  - `ui.css` contém `.ui-button:active:not(:disabled)` com `scale(.97)`.
  - `ui.css` contém `[data-slot='indicador-pendente']` com `display: none` e `[data-pendente='true']` com `animation-delay: 100ms` (ou o `animation` com `100ms` de atraso).
  - `ui.css` contém `[data-regiao-pendente][aria-busy='true']`.
  - `shell.module.css` contém `nav a:active`.
  - `button.tsx` contém `transform` na lista de `transition-[...]`.
- [ ] **Step 2: Run** `npx vitest run --project unitario src/styles/estados.test.ts`. Expected: FAIL nos cinco.
- [ ] **Step 3: Implement.** Em `ui.css`: pressionado do botão; indicador oculto por padrão, visível com `data-pendente='true'` entrando de `opacity: 0` com 100 ms de atraso; `svg` do indicador girando (`@keyframes`); região pendente com `opacity: .6` e `transition: opacity .15s`, sem `pointer-events: none`. A regra global de `globals.css` para movimento reduzido já zera a duração; o atraso continua valendo. Em `shell.module.css`: `nav a:active` com o fundo de hover e `scale(.97)`; com `.recolhido`, `nav a:has([data-pendente='true']) > svg:first-child { display: none }` para o ícone dar lugar ao indicador. Em `button.tsx`: `transition-[background-color,color,border-color,transform]`.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** `feat(ui): estado pressionado e estilos de pendente`.

### Task 2: IndicadorPendente, BotaoLink e RegiaoPendente

**Files:**
- Create: `src/components/ui/indicador-pendente.tsx`
- Create: `src/components/ui/regiao-pendente.tsx`
- Create: `src/components/ui/botao-link.tsx`
- Test: `src/components/ui/indicador-pendente.test.tsx`, `src/components/ui/botao-link.dom.test.tsx`

**Interfaces:**
- Produces:
  - `IndicadorPendente({ pendente }: { pendente: boolean }): JSX.Element` (sem hooks, serve em servidor e cliente). Renderiza `<span data-slot="indicador-pendente" data-pendente="true|false" aria-hidden="true"><LoaderCircle size={16} /></span>` e, só quando pendente, `<span className="sr-only">Carregando</span>`.
  - `'use client'` `ContextoRegiaoPendente: React.Context<((pendente: boolean) => void) | null>`.
  - `'use client'` `RegiaoPendente({ children, className, pendente = false, ...props }: ComponentProps<'div'> & { pendente?: boolean })`. Renderiza `<div data-regiao-pendente aria-busy={pendente || algumLinkPendente}>`.
  - `'use client'` `IndicadorDoLink({ aoMudar }: { aoMudar?: (pendente: boolean) => void })`: lê `useLinkStatus()`, chama `aoMudar` e o contexto da região em `useEffect` quando `pending` muda, e renderiza `IndicadorPendente`.
  - `'use client'` `BotaoLink(props: ComponentProps<typeof Link> & Pick<ComponentProps<typeof Button>, 'variant' | 'size'>)`: `<Button asChild variant size className><Link {...resto}><IndicadorDoLink />{children}</Link></Button>`.

- [ ] **Step 1: Write the failing tests.**
  - `indicador-pendente.test.tsx` (`renderToStaticMarkup`): `pendente={false}` tem `data-pendente="false"` e não contém `Carregando`; `pendente` tem `data-pendente="true"` e contém `Carregando`; os dois têm `aria-hidden="true"` no ícone.
  - `botao-link.dom.test.tsx` (`// @vitest-environment jsdom`, molde `src/components/crm/shell.dom.test.tsx`), com `vi.mock('next/link', async original => ({ ...(await original()), useLinkStatus: () => ({ pending: estado.pendente }) }))`:
    - `BotaoLink` com `href="/fila/google" variant="outline"` renderiza `a[href="/fila/google"][data-slot="button"][data-variant="outline"]` com o texto e um `[data-slot="indicador-pendente"]` dentro do `a`.
    - Com `estado.pendente = true`, o indicador tem `data-pendente="true"` e o `a` contém `Carregando`.
    - Dentro de `<RegiaoPendente>`, `estado.pendente = true` deixa o `div[data-regiao-pendente]` com `aria-busy="true"`; voltando a `false`, `aria-busy="false"`.
    - Clique barrado: com um ouvinte em captura no `document` que chama `preventDefault`, clicar no `BotaoLink` (com o `useLinkStatus` real, sem mock nesse teste) não muda `data-pendente` de `"false"`. Se o `Link` exigir contexto de roteador no jsdom, o teste usa o mock com `pending: false` e verifica só que o clique não lança erro; anotar a limitação no próprio teste.
- [ ] **Step 2: Run** `npx vitest run --project unitario src/components/ui/indicador-pendente.test.tsx src/components/ui/botao-link.dom.test.tsx`. Expected: FAIL (módulos inexistentes).
- [ ] **Step 3: Implement** os três arquivos com as assinaturas acima.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS. Depois `npm run typecheck` sem erro.
- [ ] **Step 5: Commit** `feat(ui): BotaoLink, IndicadorPendente e RegiaoPendente`.

### Task 3: Menu do shell

**Files:**
- Modify: `src/components/crm/shell.tsx`
- Test: `src/components/crm/shell-pendente.dom.test.tsx`

**Interfaces:**
- Consumes: `IndicadorDoLink({ aoMudar })` da Task 2.

- [ ] **Step 1: Write the failing test** `shell-pendente.dom.test.tsx` (molde `shell.dom.test.tsx`; `usePathname` mockado lendo uma variável `caminho`; `useLinkStatus` mockado lendo `estado.pendente`; um ouvinte em captura no `document` com `preventDefault` para o `Link` não navegar no jsdom):
  - `abre o menu e toque em outra área não fecha`: `caminho = '/meu-dia'`, vendedor, abrir menu, clicar `a[href="/fila"]` dentro do diálogo: `[role=dialog]` continua presente.
  - `toque no item do endereço atual fecha`: `caminho = '/fila'`, clicar `a[href="/fila"]`: diálogo some.
  - `área marcada mas outra tela não fecha`: `caminho = '/fila/google'`, clicar `a[href="/fila"]`: diálogo continua (o `aria-current` marca a área, o endereço não é igual).
  - `fim da navegação fecha`: com o menu aberto, `estado.pendente = true` e re-render, depois `false` e re-render: diálogo some.
  - `troca de endereço fecha`: menu aberto, `caminho = '/fila'` e re-render: diálogo some.
  - Cada item do menu (lateral e celular), a marca e "Trocar senha" contêm `[data-slot="indicador-pendente"]`.
- [ ] **Step 2: Run** `npx vitest run --project unitario src/components/crm/shell-pendente.dom.test.tsx src/components/crm/shell.dom.test.tsx`. Expected: o novo FAIL; o antigo PASS.
- [ ] **Step 3: Implement** em `shell.tsx`: tirar o `onClick={() => setAberto(false)}` do `<nav>`; cada `Link` do menu ganha `onClick` que fecha se `href === pathname`, e `<IndicadorDoLink aoMudar={...} />` depois do rótulo; `aoMudar` guarda o último valor e fecha o menu quando passa de `true` para `false`; `useEffect` em `pathname` fecha o menu; `useEffect` registra no `document` um `touchstart` passivo vazio (para o `:active` do Safari no iPhone), removido no desmonte. A marca e "Trocar senha" recebem o mesmo tratamento.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS nos dois arquivos.
- [ ] **Step 5: Commit** `feat(shell): menu mostra carregamento e só fecha quando a tela chega`.

### Task 4: Hub da Prospecção

**Files:**
- Create: `app/fila/form-localizar.tsx`
- Modify: `app/fila/central.tsx:15-22`
- Create: `src/retorno-de-toque.test.ts` (catraca)
- Test: `app/fila/central.test.tsx` (existe; acrescentar casos)

**Interfaces:**
- Consumes: `BotaoLink`, `IndicadorPendente` da Task 2.
- Produces: `FormLocalizar(): JSX.Element` (`'use client'`), com o mesmo `NativeSelect name="origem"` e as quatro opções de hoje.
- Produces: em `src/retorno-de-toque.test.ts`, `const ARQUIVOS_PRIORIDADE_1: string[]`, que as Tasks 5 e 6 ampliam.

- [ ] **Step 1: Write the failing tests.**
  - Catraca `src/retorno-de-toque.test.ts`: para cada arquivo de `ARQUIVOS_PRIORIDADE_1` (começa com `['app/fila/central.tsx']`), o conteúdo não casa `/<Button\b[^>]*\basChild\b[^>]*>\s*<Link\b/`.
  - `app/fila/central.test.tsx`: o HTML de `CentralProspeccao` tem `a[href="/fila/google"]` e `a[href="/fila/buscar?fonte=banco"]` com `data-slot="indicador-pendente"` dentro; o formulário continua com `action="/fila/localizar"` (funciona sem JavaScript) e o botão "Localizar empresas" contém `data-slot="indicador-pendente"`.
- [ ] **Step 2: Run** `npx vitest run --project unitario src/retorno-de-toque.test.ts app/fila/central.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement.** `FormLocalizar`: `<form action="/fila/localizar">` com `onSubmit` que faz `preventDefault`, monta `new URLSearchParams(new FormData(form))` e chama `iniciar(() => router.push('/fila/localizar?' + params))`; botão `type="submit"` com `<IndicadorPendente pendente={pendente} />` antes do rótulo e `aria-busy={pendente}`. `central.tsx` usa `<FormLocalizar />` e troca os dois `Button asChild + Link` por `BotaoLink`.
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS.
- [ ] **Step 5: Commit** `feat(prospeccao): hub com retorno de toque`.

### Task 5: Banco de empresas e Buscas no Google

**Files:**
- Modify: `app/fila/buscar/page.tsx:39`, `app/fila/buscar/empresas-recentes.tsx:30-31`, `app/fila/buscar/resultados.tsx:28`
- Modify: `app/fila/google/page.tsx:19,26,27,31,34` (e envolver `NavegacaoSemana` + `ListaEntregas` numa `RegiaoPendente`)
- Modify: `app/fila/google/planejamento.tsx:73` (envolver a `<section>` numa `RegiaoPendente`)
- Modify: `app/fila/google/entregas.tsx:27,39`, `app/fila/google/entrega.tsx:81,83` (envolver o retorno de `DetalheEntrega` numa `RegiaoPendente`), `app/fila/google/[id]/page.tsx:22`
- Modify: `app/empresas/google/page.tsx` (envolver `NavegacaoSemana` + `ListaEntregas` numa `RegiaoPendente`, porque compartilham os componentes)
- Modify: `src/retorno-de-toque.test.ts` (ampliar a lista)

**Interfaces:**
- Consumes: `BotaoLink`, `RegiaoPendente` da Task 2.

- [ ] **Step 1: Write the failing test:** acrescentar a `ARQUIVOS_PRIORIDADE_1` os arquivos de Banco e Google acima (exceto `app/empresas/google/page.tsx`, que é prioridade 3 e só recebe a região).
- [ ] **Step 2: Run** `npx vitest run --project unitario src/retorno-de-toque.test.ts`. Expected: FAIL listando os arquivos.
- [ ] **Step 3: Implement:** trocar cada `<Button asChild ...><Link href={x}>rótulo</Link></Button>` por `<BotaoLink href={x} ...>rótulo</BotaoLink>`, mantendo `variant`, `size`, `aria-current` e `scroll`. Os links do Drive em `entrega.tsx:64,66` ficam como estão (abrem fora do app). O `LinkFichaEmpresa` de `entrega.tsx:75` fica como está (não navega).
- [ ] **Step 4: Run** a catraca e os testes existentes dessas telas: `npx vitest run --project unitario src/retorno-de-toque.test.ts app/fila/buscar app/fila/google app/empresas/google`. Expected: PASS. Testes antigos que procuram o HTML exato de um botão-link podem precisar aceitar o `span` do indicador; ajustar a asserção sem relaxar o que ela prova.
- [ ] **Step 5: Commit** `feat(prospeccao): retorno de toque no Banco e no Google`.

### Task 6: Localizar e atendimento

**Files:**
- Modify: `app/fila/localizar/page.tsx:22,24`, `app/fila/localizar/pessoal.tsx:44,78`, `app/fila/cartao.tsx:140`, `app/fila/sem-interesse/page.tsx:19`, `app/fila/atendimento/[id]/page.tsx:11`
- Modify: `app/fila/localizar/pessoal.tsx` (a `<section aria-busy={pendente}>` dos resultados vira `<RegiaoPendente pendente={pendente}>` com os mesmos atributos)
- Modify: `src/retorno-de-toque.test.ts`

**Interfaces:**
- Consumes: `BotaoLink`, `RegiaoPendente` da Task 2.

- [ ] **Step 1: Write the failing test:** acrescentar os cinco arquivos à lista da catraca. Em `app/fila/localizar/pessoal.dom.test.tsx` (existe), acrescentar: a seção de resultados tem `data-regiao-pendente`.
- [ ] **Step 2: Run** `npx vitest run --project unitario src/retorno-de-toque.test.ts app/fila/localizar/pessoal.dom.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** as trocas como na Task 5. `RegiaoPendente` em `pessoal.tsx` recebe `aria-labelledby` e `className` que a `<section>` tinha; se a semântica de `section` com `aria-labelledby` for necessária para testes de acessibilidade existentes, `RegiaoPendente` aceita `as?: 'div' | 'section'` (decisão do construtor, desde que o teste existente continue passando).
- [ ] **Step 4: Run** `npx vitest run --project unitario src/retorno-de-toque.test.ts app/fila`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(prospeccao): retorno de toque no Localizar`.

### Task 7: Galeria, documentos e verificação

**Files:**
- Modify: `app/design/galeria.tsx` (seção "Botões e estados")
- Modify: `app/design/galeria.test.tsx`
- Modify: `docs/design/design-system-atual.md`
- Modify: `docs/db/divida-tecnica.md`

- [ ] **Step 1: Write the failing test** em `galeria.test.tsx`: a seção `#botoes` contém um `BotaoLink` de exemplo (`a[data-slot="button"]` com `[data-slot="indicador-pendente"]`) e um exemplo estático de `IndicadorPendente pendente` com o texto "Carregando".
- [ ] **Step 2: Run** `npx vitest run --project unitario app/design/galeria.test.tsx`. Expected: FAIL.
- [ ] **Step 3: Implement** na galeria: um `BotaoLink href="/design#botoes"` e um botão de demonstração com `IndicadorPendente pendente` e o texto de ajuda "Toque e segure para ver o estado pressionado.".
- [ ] **Step 4: Run** o mesmo comando. Expected: PASS. Depois a suíte inteira: `npm test`, `npm run typecheck`, `npm run lint`. Expected: tudo verde (falhas pré-existentes por arquivo local fora do git, como `CONTINUIDADE-CODEX.md`, não contam; registrar se aparecerem).
- [ ] **Step 5: Documentos.**
  - `design-system-atual.md`: linha de "Botões" com o `BotaoLink`; estados "Pressionado" e "Pendente" na seção de estados.
  - `divida-tecnica.md`: seção "Fatia retorno de toque: verificado à mão" com a tabela abaixo; achado dos três arquivos sem uso (`src/components/crm/fontes-busca.tsx`, `app/fila/localizar/formulario.tsx`, `app/fila/localizar/paginacao.tsx`); em "Gatilhos", o "Descartar" do Google sem indicador, tipo proxy de dor, erra para tarde.
- [ ] **Step 6: Verificação manual** em Android (Chrome) e iPhone (Safari), na prévia da Vercel, com rede lenta simulada (F12, Slow 4G) e no aparelho. Cada linha vira uma linha da tabela, com resultado e data:
  - toque em qualquer botão afunda na hora (inclusive no iPhone);
  - menu: Prospecção a partir de Meu dia gira e o menu fecha quando a tela chega;
  - menu: Prospecção dentro de Buscas no Google gira e volta ao hub;
  - Planejar buscas, Buscar novas empresas e Localizar empresas giram;
  - semana anterior e página seguinte esmaecem a lista;
  - navegação já pré-carregada não pisca indicador;
  - "reduzir movimento": ícone parado;
  - barra lateral recolhida: o ícone vira indicador;
  - Carteira (ficha com `Cartao`) e gestor (`/empresas/busca`, `/empresas/google`) sem regressão.
- [ ] **Step 7: Commit** `docs: retorno de toque na galeria, design system e verificação manual`.
