# Categorias no assistente do Banco: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** No Banco de empresas, o vendedor escolhe categoria e tipo de empresa e aplica CNAEs do catálogo sem IA; a IA só roda em Refinar busca, com contato e quantidade definidos pelo vendedor.

**Architecture:** Regra e dados das categorias num módulo puro em `src/lib/`. O servidor monta a visão com descrições do IBGE e a entrega ao formulário pela página; a mesma visão alimenta o contexto da IA. O Banco ganha um painel próprio; o componente compartilhado `AssistenteIaBusca` fica só com o Google.

**Tech Stack:** Next.js (App Router, versão do projeto; ler `node_modules/next/dist/docs/` antes de mexer em página ou action), TypeScript, Zod, Vitest (jsdom para `*.dom.test.tsx`), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-10-categorias-assistente-banco-design.md`

## Global Constraints

- TypeScript sem ponto e vírgula, aspas simples; regra de negócio devolve `{ ok, motivo }`, sem `throw`.
- Retorno cedo em vez de `else` aninhado.
- `features/`, `src/features/` não importam entre si; o comum fica em `src/lib/` ou `src/server/`.
- `src/server/busca-empresas/cnae-ibge.json` (95 KB) não entra no bundle do cliente: só o servidor e os testes importam.
- Textos da interface sem travessão.
- Google: nenhuma mudança de comportamento; os testes do Google passam sem edição.
- Teto da lista: 8 CNAEs. Limite de semelhança: 2/3. Quantidade: de 1 a `min(100, restante)`.
- Contato padrão do formulário: `telefoneoucelular`.
- TDD: rodar o teste e ver falhar pelo motivo certo antes de implementar. Se a implementação foi escrita antes, apagar e refazer o vermelho.

## Review Focus

1. Vendedor desmarca todas as caixas: Aplicar fica indisponível, sem apagar o CNAE do formulário. Teste na Task 4.
2. Vendedor troca de tipo depois de marcar caixas: a seleção volta a ser só o primeiro CNAE do novo tipo. Teste na Task 4.
3. Limite do dia menor que a quantidade do formulário: o campo Quantidade não passa de `min(100, restante)` e Gerar recusa valor fora disso. Teste na Task 5.
4. Pedido forjado com categoria inexistente, ou tipo sem CNAE naquela categoria: o servidor recusa com mensagem e não chama a IA. Teste na Task 2.
5. IA fora do ar com categoria: a resposta de reserva do catálogo usa os CNAEs do tipo escolhido. Teste na Task 2.

---

### Task 1: Categorias, regra de engolido e tipo de empresa

**Files:**
- Create: `src/lib/assistente-ia-categorias-banco.ts`
- Test: `src/lib/assistente-ia-categorias-banco.test.ts`

**Interfaces:**
- Consumes: `CATALOGO_PROSPECCAO`, `obterProdutoProspeccao` (`src/lib/assistente-ia-catalogo.ts`); `perfisBancoDoProduto` (`src/lib/assistente-ia-cnaes-banco.ts`).
- Produces:
  - `type TipoEmpresa = 'lojas' | 'distribuidores' | 'servicos'`
  - `const TIPOS_EMPRESA: readonly { id: TipoEmpresa; rotulo: string }[]`, com rótulos `Lojas`, `Distribuidores`, `Serviços`
  - `const CATEGORIAS_BANCO: readonly { id: string; nome: string; skus: readonly string[] }[]`: as 20 da spec, na ordem da tabela da spec
  - `type CnaeCategoria = { codigo: string; descricao: string; tipo: TipoEmpresa; produtos: number; prioritario: boolean; motivo: string }`
  - `type CategoriaBanco = { id: string; nome: string; produtos: { sku: string; nome: string; ficha: string }[]; especialidades: string[]; cnaes: CnaeCategoria[] }`
  - `tipoEmpresaCnae(codigo: string, descricao: string): TipoEmpresa`
  - `montarCategoriasBanco(descricao: (codigo: string) => string | undefined): CategoriaBanco[]`: CNAE sem descrição fica fora
  - `tiposDaCategoria(categoria: CategoriaBanco): TipoEmpresa[]`, na ordem de `TIPOS_EMPRESA`
  - `cnaesDoTipo(categoria: CategoriaBanco, tipo: TipoEmpresa): CnaeCategoria[]`: ordenado e com teto
  - `const TETO_CNAES_CATEGORIA = 8`

- [ ] **Step 1: Write the failing tests**

Nos testes, `descricao` vem de `../server/busca-empresas/cnae-ibge.json`, como em `assistente-ia-cnaes-banco.test.ts`.

```ts
test('as 20 categorias cobrem os 40 SKUs, cada SKU uma vez, nenhuma vazia', ...)
  // CATEGORIAS_BANCO.length === 20; união dos skus === CATALOGO_PROSPECCAO.map(p => p.sku) (como conjunto); sem repetição; toda categoria com skus.length > 0

test('SKUs da mesma categoria têm os mesmos CNAEs prioritários', ...)
  // prioritários = perfisBancoDoProduto(p) sem expansao → códigos ordenados; igual para todos da categoria (mensagem cita sku e vizinho)

test('todo par de SKUs da mesma categoria divide pelo menos 2/3 dos CNAEs', ...)
  // interseção/união dos códigos (prioritários + expansão) >= 2/3; mensagem cita os dois SKUs e o valor

test('o tipo sai da divisão do CNAE, com atacado na descrição valendo distribuidor', ...)
  expect(tipoEmpresaCnae('4530701', descricao('4530701')!)).toBe('distribuidores')
  expect(tipoEmpresaCnae('4530703', descricao('4530703')!)).toBe('lojas')
  expect(tipoEmpresaCnae('4713002', descricao('4713002')!)).toBe('lojas')
  expect(tipoEmpresaCnae('4649401', descricao('4649401')!)).toBe('distribuidores')
  expect(tipoEmpresaCnae('8020001', descricao('8020001')!)).toBe('servicos')

test('câmeras: tipos, contagem de produtos e prioritários antes no empate', ...)
  // categoria 'cameras': tiposDaCategoria → ['lojas','distribuidores','servicos']
  // cnaesDoTipo(cameras,'servicos').map(c => [c.codigo, c.produtos]) → [['4321500',11],['8020001',11],['6190601',10]]
  // cnaesDoTipo(cameras,'distribuidores')[0] → { codigo: '4649401', produtos: 11, prioritario: true }

test('acessórios de carro têm lojas e distribuidores; bomba e organizador ficam em categorias separadas', ...)
  // 'organizador-carro': tiposDaCategoria → ['lojas','distribuidores']; 'bomba-ar' também

test('projetores mostram Lojas de games na lista de Lojas', ...)
  // cnaesDoTipo(projetores,'lojas') contém { codigo: '4763601', produtos: 2, prioritario: false }

test('pet ordena pelo número de produtos e nenhum tipo passa do teto', ...)
  // em pet/lojas, '4753900' (só QS-026) vem depois dos CNAEs com 3 produtos
  // para toda categoria e tipo: cnaesDoTipo(...).length <= TETO_CNAES_CATEGORIA

test('a categoria junta nome, ficha e especialidades de todos os produtos', ...)
  // 'perifericos'.produtos.map(p => p.sku) → ['MN-TEC','QS-011']; especialidades = união sem repetição
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/lib/assistente-ia-categorias-banco.test.ts`
Expected: FAIL com "Failed to resolve import ./assistente-ia-categorias-banco".

- [ ] **Step 3: Implement `src/lib/assistente-ia-categorias-banco.ts`**

Tipo: 46, ou descrição com `ATACADO` ou `ATACADISTA` (sem diferenciar maiúsculas), vira `distribuidores`; 45 e 47 viram `lojas`; o resto vira `servicos`.

`montarCategoriasBanco`:
- Para cada CNAE, junta os `perfisBancoDoProduto` dos SKUs da categoria.
- `produtos` é quantos SKUs o usam.
- `prioritario` vale quando algum SKU o tem fora da expansão.
- `motivo` vem do primeiro perfil que o contém, na ordem dos SKUs.

`cnaesDoTipo` ordena por `produtos` decrescente, depois prioritário primeiro, depois código, e corta em `TETO_CNAES_CATEGORIA`. O módulo não importa o JSON do IBGE.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/lib/assistente-ia-categorias-banco.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/assistente-ia-categorias-banco.ts src/lib/assistente-ia-categorias-banco.test.ts
git commit -m "feat: categorias do Banco com regra de engolido e tipo de empresa"
```

---

### Task 2: Servidor: visão das categorias e entrada da IA por categoria

**Files:**
- Create: `src/server/busca-empresas/categorias-banco.ts`
- Modify: `src/lib/assistente-ia.ts` (`EntradaAssistente`)
- Modify: `src/server/contexto-assistente-ia.ts` (schema, `prepararContextoAssistente`, `mensagemCatalogo`)
- Modify: `src/server/busca-empresas/assistente-ia.ts` (`alternativaDoCatalogo` sem mudança de regra; confirmar que usa os perfis do tipo)
- Test: `src/server/busca-empresas/categorias-banco.test.ts`, `app/fila/buscar/sugestoes-ia.test.tsx`

**Interfaces:**
- Consumes: Task 1 inteira; `descricoes` e `cnaeOficial` de `src/server/busca-empresas/candidatos-cnae.ts`.
- Produces:
  - `categoriasBanco(): CategoriaBanco[]`, que chama `montarCategoriasBanco` com a descrição do IBGE
  - `EntradaAssistente.produto` ganha `{ categoria: string }`; `EntradaAssistente` ganha `tipo?: TipoEmpresa`
  - Mensagens de recusa: `'Escolha uma categoria do catálogo.'` e `'Escolha um tipo de empresa com CNAEs nesta categoria.'`

- [ ] **Step 1: Write the failing tests**

```ts
// categorias-banco.test.ts
test('a visão traz a descrição oficial de cada CNAE', ...)
  // categoriasBanco().find(c => c.id === 'cameras')!.cnaes.find(c => c.codigo === '4321500')!.descricao === descricoes['4321500']

// sugestoes-ia.test.tsx (padrão do arquivo: fetch mockado, CRM_BANCO_IA_ATIVA=1)
test('categoria e tipo mandam ao Claude os produtos e só os CNAEs daquele tipo', ...)
  // sugerirFiltrosBancoAcao({ produto: { categoria: 'cameras' }, tipo: 'servicos' })
  // corpo enviado: messages[0].content contém 'ES-P9' e 'IC-Q10'; os perfis enviados têm códigos exatamente {'4321500','8020001','6190601'}
test('categoria inexistente é recusada sem chamar o Claude', ...)
  // { produto: { categoria: 'nao-existe' }, tipo: 'lojas' } → { ok: false, motivo: 'Escolha uma categoria do catálogo.' }; requisicao não chamada
test('tipo sem CNAE na categoria é recusado sem chamar o Claude', ...)
  // { produto: { categoria: 'bomba-ar' }, tipo: 'servicos' } → { ok: false, motivo: 'Escolha um tipo de empresa com CNAEs nesta categoria.' }
test('a especialidade não remove CNAE prioritário da categoria', ...)
  // { categoria: 'cameras', tipo: 'distribuidores', especialidade: 'Monitoramento' } → perfis enviados incluem '4649401'
test('sem resposta do Claude, a reserva do catálogo usa os CNAEs do tipo escolhido', ...)
  // fetch responde 500; { categoria: 'cameras', tipo: 'servicos' } → ok, fonte 'catalogo', todos os cnaes ⊂ {'4321500','8020001','6190601'}
test('o Google recusa entrada por categoria', ...)
  // prepararContextoAssistente({ produto: { categoria: 'cameras' }, tipo: 'lojas' }, 'google') → ok false
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run src/server/busca-empresas/categorias-banco.test.ts app/fila/buscar/sugestoes-ia.test.tsx`
Expected: FAIL. O módulo novo não existe, e o schema estrito recusa `categoria`.

- [ ] **Step 3: Implement**

- `prepararContextoAssistente` aceita `{ categoria }` só com `origem === 'banco'`, e o `tipo` é obrigatório nesse caso.
- Os perfis passam a ser um por CNAE de `cnaesDoTipo`: `{ id: codigo, rotulo: descricao, nicho: descricao, cnaes: [{ codigo, motivo, amplo: true }], especialidades: categoria.especialidades }`.
- A especialidade não filtra os perfis.
- O contexto segue com `origem: 'catalogo'`. `ficha` passa a ser `{ categoria: nome, produtos }`, e `mensagemCatalogo` serializa isso como `produto`.
- O caminho por SKU continua aceito. O Google usa esse caminho.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run src/server app/fila/buscar/sugestoes-ia.test.tsx src/lib`
Expected: PASS, incluindo os testes antigos de SKU.

- [ ] **Step 5: Commit**

```bash
git add src/server src/lib/assistente-ia.ts app/fila/buscar/sugestoes-ia.test.tsx
git commit -m "feat: assistente do Banco aceita categoria e tipo de empresa"
```

---

### Task 3: Contato sai da IA

**Files:**
- Modify: `src/server/busca-empresas/assistente-ia.ts` (campo `contato` do `perfilEmpresa`; texto da instrução "Sugira matriz ou filial, idade em dias ou contato disponível…" passa a "Sugira matriz ou filial ou idade em dias somente quando ajudarem o objetivo." e a última instrução ganha "contato disponível" na lista do que não sugerir)
- Modify: `src/lib/assistente-ia-banco.ts` (`PerfilEmpresaSugerido` sem `contato`; `prepararAplicacaoSugestaoBanco` sem o bloco de contato)
- Modify: `app/fila/buscar/revisao-perfil-banco.tsx` (sem a hipótese de contato)
- Test: `app/fila/buscar/sugestoes-ia.test.tsx`, `src/lib/assistente-ia-banco.test.ts`

**Interfaces:**
- Produces: `PerfilEmpresaSugerido` sem `contato`. `CAMPOS_REVISAVEIS` mantém "Contato disponível", porque a Task 5 aplica contato vindo do vendedor.

- [ ] **Step 1: Write the failing tests**

```ts
test('o esquema pedido ao Claude não tem contato e a instrução proíbe sugeri-lo', ...)
  // no corpo enviado: output_config.format.schema sem 'contato' em perfilEmpresa.properties; system contém 'contato disponível' na frase de "Não sugira"
test('contato devolvido pelo Claude é descartado sem perder o resto do perfil', ...)
  // resposta com perfilEmpresa { portes: {...}, contato: {...} } → sugestão com perfilEmpresa.portes e sem contato
```

Atualizar os testes que esperavam contato: o caso de `sugestoes-ia.test.tsx:118` e o de "traduz o perfil aprovado" em `assistente-ia-banco.test.ts`.

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run app/fila/buscar/sugestoes-ia.test.tsx src/lib/assistente-ia-banco.test.ts`
Expected: FAIL nos dois testes novos.

- [ ] **Step 3: Implement the removals listed in Files**

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run app/fila/buscar src/lib/assistente-ia-banco.test.ts && npx tsc --noEmit`
Expected: PASS e nenhum erro de tipo.

- [ ] **Step 5: Commit**

```bash
git commit -am "feat: contato disponível deixa de ser sugerido pela IA"
```

---

### Task 4: Painel do Banco: categoria, tipo e CNAEs sem IA

**Files:**
- Create: `app/fila/buscar/assistente-categorias.tsx`
- Create: `app/fila/buscar/assistente-categorias.module.css`
- Modify: `app/fila/buscar/assistente-ia.tsx` (`AssistenteIaBanco` passa a renderizar o painel novo)
- Modify: `app/fila/buscar/page.tsx`, `app/fila/buscar/formulario-completo.tsx`, `app/fila/buscar/formulario.tsx` (`categorias` vai da página até o assistente)
- Modify: `src/components/crm/assistente-ia-busca.tsx` (só `export` de `MascoteAssistente`)
- Test: `app/fila/buscar/assistente-categorias.dom.test.tsx`

**Interfaces:**
- Consumes: `CategoriaBanco`, `TipoEmpresa`, `TIPOS_EMPRESA`, `tiposDaCategoria`, `cnaesDoTipo` (Task 1); `categoriasBanco()` (Task 2), chamada em `page.tsx`.
- Produces:
  - `AssistenteCategoriasBanco(props: { categorias: CategoriaBanco[]; bloqueado: boolean; filtrosAtuais: FiltrosBanco; regioesAtuais: RegiaoAssistente[]; quantidadeAtual: string; restante: number; aoAplicar: (campos: Partial<FiltrosBanco>, regioes?: RegiaoAssistente[], quantidade?: string) => void; gerarAcao: (entrada: EntradaAssistente) => Promise<ResultadoAssistente<SugestaoBanco>> })`
  - O botão de abrir continua "Sugerir filtros com IA", e o painel continua sendo `PainelSobrepostoCrm` com o mesmo título, a guarda de edição (`useGuardaEdicao`) e o mascote.

- [ ] **Step 1: Write the failing tests** (jsdom; `gerarAcao` é `vi.fn()`; categorias de `montarCategoriasBanco` com o JSON do IBGE)

```ts
test('escolher categoria e tipo mostra os CNAEs do tipo sem chamar a IA', ...)
  // escolhe 'Câmeras de segurança'; marca 'Serviços'; lista mostra 3 linhas com '11 de 11 produtos' na primeira; gerarAcao não chamado
test('só o primeiro CNAE vem marcado e Aplicar grava os marcados em cnaes', ...)
  // marca também o segundo; clica Aplicar filtros → aoAplicar(expect.objectContaining({ cnaes: ['4321500','8020001'] }), undefined, undefined)
test('categoria com um tipo só já vem com ele marcado', ...)
  // monta com categorias filtradas para uma de tipo único (ex.: fixture com só 'lojas') → radio marcado e lista visível
test('sem nenhuma caixa marcada, Aplicar fica indisponível', ...)          // Review Focus 1
test('trocar o tipo volta a marcar só o primeiro CNAE do novo tipo', ...)  // Review Focus 2
test('a busca de categoria acha a categoria pelo nome de um produto dela', ...)
  // digitar 'caneta' oferece 'Minicâmeras espiãs'
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run app/fila/buscar/assistente-categorias.dom.test.tsx`
Expected: FAIL com o import não resolvido.

- [ ] **Step 3: Implement the panel**

- Categoria: combobox no padrão de `BuscaProdutoAssistente`. A busca casa nome da categoria, nome do produto ou SKU, e cada opção mostra "N produtos".
- Tipo: grupo de rádios com os `tiposDaCategoria`.
- Lista de CNAEs: caixas com código, descrição e "N de M produtos".
- Regiões: `RegioesAssistente` com limite 20.
- Aplicar: `prepararAplicacaoSugestaoBanco` não serve, porque não há sugestão. Montar `{ cnaes }` e passar pelo aviso de substituição de "CNAEs principais". Para isso, exportar `substituicoesDoRascunho` de `src/lib/assistente-ia-banco.ts`.
- Nesta task, Refinar ainda não existe.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run app/fila/buscar && npx tsc --noEmit`
Expected: PASS. Os testes do painel antigo do Banco em `formulario.dom.test.tsx` que falharem são reescritos para o fluxo novo nesta task, sem apagar cenário de região ou guarda de edição.

- [ ] **Step 5: Commit**

```bash
git add app/fila/buscar src/components/crm/assistente-ia-busca.tsx src/lib/assistente-ia-banco.ts
git commit -m "feat: painel do Banco por categoria e tipo de empresa"
```

---

### Task 5: Refinar busca com IA, Você define e sugestão inteira

**Files:**
- Modify: `app/fila/buscar/assistente-categorias.tsx`
- Modify: `app/fila/buscar/formulario-completo.tsx` (`aplicarSugestao` recebe `quantidade` e chama `setQuantidade`)
- Test: `app/fila/buscar/assistente-categorias.dom.test.tsx`

**Interfaces:**
- Consumes: `RevisaoPerfilBanco`, `prepararAplicacaoSugestaoBanco`, `SelecaoPerfilBanco` (já existentes, sem contato depois da Task 3); `CONTATOS_BANCO`; entrada da Task 2.
- Produces: nada para tarefas seguintes.

- [ ] **Step 1: Write the failing tests**

```ts
test('Refinar mostra Você define com contato e quantidade do formulário', ...)
  // abre 'Refinar busca com IA': select 'Contato disponível' com valor de filtrosAtuais.contato; input 'Quantidade' com quantidadeAtual; max = min(100, restante)
test('Gerar sugestões só existe dentro de Refinar e manda categoria, tipo, especialidade e detalhes', ...)
  // antes de abrir: nenhum botão 'Gerar sugestões'; depois: gerarAcao chamado com { produto: { categoria: 'cameras' }, tipo: 'servicos', detalhes: '...' }
test('sem tipo, Gerar sugestões fica indisponível com a orientação', ...)
  // texto 'Escolha o tipo de empresa'
test('quantidade fora do limite do dia impede gerar', ...)                 // Review Focus 3
  // restante = 5, quantidade '10' → mensagem de erro no campo, gerarAcao não chamado
test('com sugestão escolhida, Aplicar usa a sugestão inteira e leva contato e quantidade', ...)
  // gerarAcao resolve com sugestão { cnaes:[{codigo:'8020001',...}], palavras:['vigilancia'] }; caixas da lista com '4321500' marcada
  // Aplicar → aoAplicar(objectContaining({ cnaes:['8020001'], palavras:['vigilancia'], contato:'telefoneoucelular' }), undefined, '20'); cnaes não contém '4321500'
test('trocar categoria ou tipo descarta as sugestões', ...)
test('a revisão do perfil não oferece contato', ...)
```

- [ ] **Step 2: Run to verify it fails**

Run: `npx vitest run app/fila/buscar/assistente-categorias.dom.test.tsx`
Expected: FAIL nos testes novos.

- [ ] **Step 3: Implement**

- Refinar busca com IA: seção recolhível com "Você define" (contato e quantidade, obrigatórios) e "A IA sugere a partir de" (especialidade com a união da categoria, detalhes até `LIMITE_DESCRICAO_IA`).
- Gerar sugestões: sugestões em rádio, com a revisão do perfil e o aviso de substituição como hoje.
- Aplicar sem sugestão: aplica as caixas, como na Task 4.
- Aplicar com sugestão: aplica `prepararAplicacaoSugestaoBanco`, mais `contato` e a quantidade.
- Mensagens de geração, de reserva do catálogo e o estado do mascote seguem os textos atuais de `assistente-ia-busca.tsx`.

- [ ] **Step 4: Run to verify it passes**

Run: `npx vitest run app/fila/buscar && npx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add app/fila/buscar
git commit -m "feat: refinar com IA no Banco, com contato e quantidade do vendedor"
```

---

### Task 6: Componente compartilhado só do Google, e2e e documentos

**Files:**
- Modify: `src/components/crm/assistente-ia-busca.tsx` (sai `perfisBanco`, sai `exibirMascote` com o que só ele liga, sai o `optgroup` Prioritários/Expansão)
- Modify: `tests/e2e/assistente-sku.spec.ts` (blocos do Banco: fluxo categoria → tipo → aplicar; e Refinar → gerar → aplicar com contato e quantidade)
- Modify: `docs/superpowers/specs/2026-11-13-cnaes-sku-banco-design.md` (nota no topo apontando para a spec de categorias, que substitui o fluxo de público por SKU no Banco)
- Test: os testes existentes do componente e do Google

**Interfaces:**
- Consumes: tudo das tarefas anteriores.

- [ ] **Step 1: Write the failing e2e change** no bloco do Banco de `assistente-sku.spec.ts`

O e2e escolhe "Câmeras de segurança", depois "Serviços", aplica e confere o CNAE `4321500` no formulário. Depois abre "Refinar busca com IA", gera com o mock existente do e2e, aplica e confere contato e quantidade no formulário.

- [ ] **Step 2: Run e2e to verify the Banco block fails**

Run: `npm run test:e2e -- assistente-sku`
Expected: o bloco do Google passa e o do Banco falha. Se o e2e não roda localmente, confirmar no CI do PR.

- [ ] **Step 3: Remove the Banco-only props from `AssistenteIaBusca`**

Isso só pode acontecer depois que nenhum chamador as usa. Rodar `grep -rn "perfisBanco\|exibirMascote" app src` antes.

- [ ] **Step 4: Run everything**

Run: `npx tsc --noEmit && npx eslint app src tests && npx vitest run --project unitario`
Expected: tudo verde, com os testes do Google sem edição (`git diff --stat` não mostra mudanças em `app/fila/google/`).

- [ ] **Step 5: Commit e PR**

```bash
git add -A src app tests docs/superpowers/specs/2026-11-13-cnaes-sku-banco-design.md
git commit -m "refactor: assistente compartilhado fica só com o Google; e2e do Banco por categoria"
git push -u origin feat/categorias-assistente-banco
```

Abrir o PR contra `main` com spec e plano linkados.
