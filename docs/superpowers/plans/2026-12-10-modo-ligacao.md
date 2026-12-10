# Modo ligação: plano de implementação

> **Para agentes:** sub-skill obrigatória: superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans, tarefa por tarefa. Os passos usam `- [ ]` para acompanhamento.

**Objetivo:** uma tela de foco que mostra uma empresa "A contatar" por vez, com Ligar em destaque, quatro resultados e "Registrar e próxima", aberta por um botão na Localizar empresas.

**Arquitetura:** a rodada é estado do cliente (`sessionStorage`) calculado por funções puras em `src/lib/modo-ligacao.ts`. A página `app/fila/ligacao` lê a prospecção pessoal por uma server action que força `disponibilidade=disponivel`. O registro reaproveita `FormularioContato` com uma variante visual nova, `visual="ligacao"`, que mantém a mesma gravação, chave idempotente, rascunho e envio pendente.

**Stack:** Next.js (App Router, ver `node_modules/next/dist/docs/` antes de escrever código de rota), TypeScript, Vitest (projetos `unitario` e `integracao`), Playwright (`npm run test:e2e`), PostgreSQL com RLS.

**Spec:** `docs/superpowers/specs/2026-12-10-modo-ligacao-design.md` (aprovada em 10/12/2026). Leia a spec junto com este plano.

## Restrições globais

- TDD: o teste falha primeiro, sempre. Se a implementação vier antes do vermelho, pare e refaça o vermelho. A única exceção marcada é o teste de caracterização da Tarefa 1.
- Branch `feat/modo-ligacao` (worktree `.claude/worktrees/modo-ligacao`). Nunca commit na `main`.
- `features/` não importa de outra `features/`. O comum fica em `src/lib/` ou `src/components/`. `app/` pode importar de `features/`.
- Sem migração nesta fatia. Nenhuma regra de dono ou permissão no TypeScript.
- Gravação só por `registrarContatoAcao` via `FormularioContato`. Nada chama `atendimento_iniciar` no modo.
- Sem travessão nos textos da interface. Estado e explicação em elementos separados.
- Textos fixos, exatamente assim: `Modo ligação`, `Começar modo ligação`, `Só entram empresas da sua prospecção que ainda não tiveram contato seu. Você liga, registra e já vai para a próxima.`, `Origem`, `Nicho`, `Bairro`, `Google e Banco`, `Google`, `Banco`, `Também filtrando por:`, `Limpar estes filtros`, `Pular empresas sem telefone`, `<N> empresas para ligar, as mais recentes primeiro.`, `Nenhuma empresa a contatar com esses filtros`, `Começar <N> ligações`, `Sair`, `<X> de <N>`, `A contatar`, `Falar com <nome>`, `Telefone principal`, `Ligar`, `WhatsApp`, `Outro número (<N>)`, `Ver ficha`, `Sobre a empresa`, `Ver histórico (<N>)`, `Ver histórico`, `Nenhum contato registrado ainda`, `Como foi?`, `Não atendeu`, `Pediu para ligar depois`, `Sem interesse`, `Tem interesse`, `Liguei, não falei com ninguém`, `Falei, ligar em outro momento`, `Falei, não tem interesse`, `Falei, quer conversar`, `Quando?`, `Hoje, mais tarde`, `Amanhã`, `Em 1 semana`, `Escolher data`, `O que fazer no retorno`, `Ligar de novo`, `Adicionar nota`, `Escolha o que aconteceu`, `Registrar e próxima`, `Pular esta empresa`, `Você ligou para todas as empresas desta rodada`, `Recomeçar com as puladas`, `Voltar para Localizar`.
- Alvos de toque com pelo menos 44 px e o retorno de toque do design system.
- Data civil sempre por `dataCivilSaoPaulo` (`src/lib/agenda-periodos.ts:3`).
- Depois de acrescentar teste unitário: `npm run test:inventario`, e `tests/inventario-unitario.txt` vai junto no commit.
- Rodada longa parada sem motivo: antes de culpar o código, confira a suspensão do Windows (Kernel-Power 506/507).

## Pontos de atenção na revisão

1. **A empresa da vez muda em outra aba** (registrada, arquivada ou versão nova). O esperado: o erro do formulário aparece, "Pular esta empresa" continua disponível e tira a empresa da rodada. Teste na Tarefa 3.
2. **`sessionStorage` indisponível** (navegação privada, cota cheia). O esperado: a rodada segue em memória, sem quebrar; só não sobrevive a recarregar. Teste na Tarefa 1.
3. **Teclas 1 a 4 com o foco num campo de texto** (nota, retorno). O esperado: o número é digitado no campo e o resultado não muda. Teste na Tarefa 2.
4. **Empresas novas entram na prospecção durante a rodada** e a lista fica maior que o N do início. O esperado: elas aparecem na sequência normalmente e o progresso nunca passa de `N de N`. Teste na Tarefa 1.
5. **Filtro inválido na URL do modo** (`/fila/ligacao?cnpj=abc`). O esperado: a mesma mensagem da Localizar ("Um dos filtros é inválido…") com link para voltar, sem erro de servidor. Teste na Tarefa 3.

---

### Tarefa 1: a rodada (funções puras) e a caracterização do registro sem iniciar

**Arquivos:**
- Criar: `src/lib/modo-ligacao.ts`, `src/lib/modo-ligacao.test.ts`
- Criar: `tests/integracao/modo-ligacao.test.ts`

**Interfaces (produz):**

```ts
import type { EmpresaPessoal, FiltrosPessoais } from './prospeccao-pessoal'
export type EmpresaLigacao = EmpresaPessoal & { id: string; versao: number }
export type Rodada = {
  consulta: string            // urlLigacao(filtros, pularSemTelefone), identifica a rodada
  total: number               // N do início
  registradas: string[]; puladas: string[]; semTelefone: string[]
  atual: EmpresaLigacao | null // a empresa da vez, guardada inteira para voltar a ela após recarregar
}
export function urlLigacao(filtros: FiltrosPessoais, pularSemTelefone: boolean): string
  // '/fila/ligacao?' + filtros sem 'pagina' e sem 'disponibilidade', na ordem de CAMPOS_PESSOAIS, + 'semTelefone=pular|incluir'
export function filtrosDaLigacao(params: Record<string, string | string[] | undefined>):
  { ok: true; filtros: FiltrosPessoais; pularSemTelefone: boolean } | { ok: false }
  // usa lerFiltrosPessoais; força disponibilidade 'disponivel'; semTelefone ausente = pular
export function novaRodada(consulta: string, total: number): Rodada
export function escolherProxima(empresas: EmpresaLigacao[], r: Rodada, pularSemTelefone: boolean):
  { empresa: EmpresaLigacao | null; semTelefone: string[] }
  // primeira empresa fora de registradas/puladas/semTelefone; as sem telefone encontradas antes dela voltam em semTelefone quando pularSemTelefone
export function comAtual(r: Rodada, e: EmpresaLigacao | null): Rodada
export function registrar(r: Rodada, id: string): Rodada   // entra em registradas, atual = null
export function pular(r: Rodada, id: string): Rodada       // entra em puladas, atual = null
export function marcarSemTelefone(r: Rodada, ids: string[]): Rodada
export function recomecarComPuladas(r: Rodada): Rodada     // puladas = [], total = puladas.length anterior, registradas e semTelefone mantidos
export function progresso(r: Rodada): { feitas: number; total: number }  // feitas = min(total, registradas+puladas+semTelefone)
export type AtalhoRetorno = 'hoje' | 'amanha' | 'semana'
export function dataDoAtalho(atalho: AtalhoRetorno, agora: Date): string // 'AAAA-MM-DD' em São Paulo: +0, +1, +7 dias
export const CHAVE_RODADA = 'crm:modo-ligacao:v1'
export function lerRodada(consulta: string): Rodada | null   // null se a chave guarda outra consulta, se o JSON é inválido ou sem sessionStorage
export function gravarRodada(r: Rodada): void               // try/catch, falha silenciosa
```

- [ ] **Passo 1: testes que falham**

```ts
// src/lib/modo-ligacao.test.ts
test('urlLigacao leva os filtros, tira página e disponibilidade e diz o que fazer sem telefone', () => {
  expect(urlLigacao({ origem: 'google', nicho: 'Restaurantes', disponibilidade: 'comigo', pagina: '3' }, true))
    .toBe('/fila/ligacao?origem=google&nicho=Restaurantes&semTelefone=pular')
})
test('filtrosDaLigacao força disponivel e recusa filtro inválido', () => {
  expect(filtrosDaLigacao({ nicho: 'Bares', semTelefone: 'incluir' })).toEqual({ ok: true, filtros: { nicho: 'Bares', disponibilidade: 'disponivel' }, pularSemTelefone: false })
  expect(filtrosDaLigacao({ cnpj: 'abc' })).toEqual({ ok: false })
})
test('escolherProxima pula registradas, puladas e, se pedido, as sem telefone', () => {
  // [A(sem tel), B(registrada), C(pulada), D(com tel)] → { empresa: D, semTelefone: ['A'] }; com pularSemTelefone=false → { empresa: A, semTelefone: [] }
})
test('escolherProxima devolve null quando ninguém sobra', ...)
test('progresso soma registradas, puladas e sem telefone e nunca passa do total', () => {
  // total 2 com 3 registradas → { feitas: 2, total: 2 }
})
test('recomecarComPuladas volta só as puladas', ...)  // sem telefone não voltam
test('dataDoAtalho usa a data de São Paulo', () => {
  const agora = new Date('2026-12-10T02:30:00Z') // 09/12 23:30 em São Paulo
  expect(dataDoAtalho('hoje', agora)).toBe('2026-12-09')
  expect(dataDoAtalho('amanha', agora)).toBe('2026-12-10')
  expect(dataDoAtalho('semana', agora)).toBe('2026-12-16')
})
test('lerRodada ignora outra consulta e JSON inválido; gravarRodada não quebra sem sessionStorage', ...)
  // vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota') }) → gravarRodada não lança
```

```ts
// tests/integracao/modo-ligacao.test.ts (caracterização: deve passar de primeira; se falhar, pare e avise)
test('registrar contato em empresa A contatar sem iniciar grava, preenche iniciada_em e tira de disponivel', ...)
  // padrão de contato-registrar.test.ts: empresa com vínculo do vendedor, iniciada_em nulo
  // prospeccao_pessoal('{"disponibilidade":"disponivel"}') contém a empresa
  // contato_registrar_direto(...,'nao_atendeu',NULL,NULL,NULL) → ok
  // iniciada_em não é nulo; prospeccao_pessoal('{"disponibilidade":"disponivel"}') não contém mais a empresa
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/lib/modo-ligacao.test.ts`. O esperado: FAIL, módulo inexistente. Rode `npx vitest run tests/integracao/modo-ligacao.test.ts`. O esperado: PASS (caracterização).

- [ ] **Passo 3: implementar `src/lib/modo-ligacao.ts`**

`dataDoAtalho` soma dias à data civil de `dataCivilSaoPaulo(agora)` em UTC (`Date.UTC`), sem depender do fuso da máquina.

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2, `npm run test:inventario` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add src/lib/modo-ligacao.ts src/lib/modo-ligacao.test.ts tests/integracao/modo-ligacao.test.ts tests/inventario-unitario.txt
git commit -m "feat: rodada do modo ligação em funções puras"
```

### Tarefa 2: variante `ligacao` do formulário de contato

**Arquivos:**
- Criar: `src/features/contato/campos-ligacao.tsx`, `src/features/contato/formulario-ligacao.dom.test.tsx`
- Modificar: `src/features/contato/formulario.tsx` (prop `visual`, tipos oferecidos, trava de incompleto)

**Interfaces:**
- Consome: `dataDoAtalho`, `AtalhoRetorno` (Tarefa 1); `validarContatoDireto` (`src/features/contato/regras.ts`).
- Produz: `FormularioContato` aceita `visual?: 'fila' | 'ligacao'`. Com `'ligacao'`:
  - oferece só `nao_atendeu`, `retornar_depois`, `sem_interesse`, `interessado`, nesta ordem, como botões grandes de escolha única (`<input type="radio">` dentro de `<label>`), com rótulo e texto menor da tabela da spec, legenda `Como foi?`;
  - teclas `1` a `4` escolhem o resultado quando `document.activeElement` não é `input`, `textarea` ou `select` (ouvinte no `form`, não global);
  - ao escolher `retornar_depois` com retorno vazio: `proximoPasso = 'Ligar de novo'` e `proximoPassoData = dataDoAtalho('amanha', new Date())`; mostra `Quando?` com os atalhos e `Escolher data` (abre `<input type="date">`), e o campo `O que fazer no retorno`;
  - `interessado` mostra os mesmos dois campos, vazios e opcionais;
  - nota atrás do botão `Adicionar nota`;
  - não mostra os campos de próximo passo e data genéricos nem os textos de destino;
  - `registroBloqueado` também trava quando `validarContatoDireto(atual, 'inicial')` não é ok; a dica continua `Escolha o que aconteceu` sem tipo.
- Sem `visual`, o formulário fica exatamente como hoje.

- [ ] **Passo 1: testes que falham**

```tsx
// formulario-ligacao.dom.test.tsx (props mínimas: empresaId, versao: 3, fase: 'inicial', visual: 'ligacao', rotuloSalvar: 'Registrar e próxima')
test('mostra só os quatro resultados, como escolha única', ...)          // 4 radios; nenhum 'Não liguei' nem 'Combinamos'
test('Registrar e próxima nasce desativado com Escolha o que aconteceu', ...)
test('tecla 2 escolhe Pediu para ligar depois e preenche Ligar de novo e amanhã', ...) // vi.setSystemTime; data = dataDoAtalho('amanha')
test('tecla dentro do campo de nota não muda o resultado', ...)          // foco na nota, digita '3' → tipo continua o anterior
test('retorno sem data trava o envio', ...)                              // limpa a data → botão desativado
test('Em 1 semana grava a data de daqui a 7 dias', ...)
test('Tem interesse envia sem próximo passo', ...)                        // registrarContatoAcao mockado recebe tipo interessado, proximoPasso ''
test('sem visual ligacao o formulário continua com os seis rótulos de hoje', ...)
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/features/contato/formulario-ligacao.dom.test.tsx`. O esperado: FAIL.

- [ ] **Passo 3: implementar**

`campos-ligacao.tsx` recebe `{ atual, alterar, congelado, idBase }` e desenha os campos. `formulario.tsx` escolhe entre os campos de hoje e `CamposLigacao` pelo `visual`. Rode também `npx vitest run src/features/contato app/fila` para garantir que nada mudou fora da variante.

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2 e 3, `npm run test:inventario` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add src/features/contato tests/inventario-unitario.txt
git commit -m "feat: formulário de contato com a variante do modo ligação"
```

### Tarefa 3: rota, sequência e tela de foco

**Arquivos:**
- Criar: `app/fila/ligacao/page.tsx`, `app/fila/ligacao/acoes.ts`, `app/fila/ligacao/modo.tsx`, `app/fila/ligacao/empresa-foco.tsx`, `app/fila/ligacao/ligacao.module.css`
- Testes: `app/fila/ligacao/modo.dom.test.tsx`, `app/fila/ligacao/page.test.tsx`

**Interfaces:**
- Consome: Tarefa 1 inteira; `FormularioContato` com `visual="ligacao"` (Tarefa 2); `lerEmpresasPessoais` (`src/server/prospeccao-pessoal.ts`); `lerHistorico` (`src/features/contato/historico.ts`); `TelefonesEmpresa`, `DadosEmpresaPainel`, `LinhaDoTempo`; `linkTelefone` (`src/lib/telefone`).
- Produz (`acoes.ts`, `'use server'`, ambas com `exigir('vendedor')`):

```ts
export async function lerPaginaLigacaoAcao(filtros: FiltrosPessoais, pagina: number):
  Promise<{ ok: true; empresas: EmpresaLigacao[]; total: number } | { ok: false; erro: string }>
  // força disponibilidade 'disponivel'; descarta linhas sem id ou versão
export async function lerHistoricoLigacaoAcao(empresaId: string):
  Promise<{ ok: true; contatos: Contato[] } | { ok: false }>
```

- Produz (`modo.tsx`): `ModoLigacao({ filtros, pularSemTelefone, rotuloFiltros }: { filtros: FiltrosPessoais; pularSemTelefone: boolean; rotuloFiltros: string })`. `rotuloFiltros` é `Minha prospecção: <nicho>, <bairro>` montado na página.

**Fluxo decidido:**

1. `page.tsx` lê `filtrosDaLigacao(searchParams)`. Inválido: a mensagem de filtro inválido da Localizar e `BotaoLink` para `/fila/localizar`.
2. `ModoLigacao` monta: `lerRodada(consulta)`; sem rodada, lê a página 1 e grava `novaRodada(consulta, total)`.
3. Escolher a empresa da vez: se `rodada.atual` existe, usa. Senão, lê páginas a partir da 1 com `lerPaginaLigacaoAcao` e aplica `escolherProxima` em cada uma até achar ou acabar (`pagina * 20 >= total`); as `semTelefone` devolvidas entram por `marcarSemTelefone`. Grava `comAtual`.
4. `EmpresaFoco` desenha o cabeçalho (`Modo ligação`, `rotuloFiltros`, barra e `<X> de <N>` de `progresso`, `Sair` para `/fila/localizar?` com os filtros), o bloco principal e `Sobre a empresa` (origem e data de `recebidaEm`, porte, ano de `abertura`; nicho no lugar da atividade).
5. `Ver histórico`: `lerHistoricoLigacaoAcao` quando a empresa aparece. Com contatos, `Ver histórico (<N>)` abre `LinhaDoTempo` em `PainelSobrepostoCrm`. Sem contatos ou falha de leitura, `disabled` e `Nenhum contato registrado ainda` num `<p>` ligado por `aria-describedby`.
6. Formulário: `<FormularioContato key={empresa.id} empresaId versao={empresa.versao} fase="inicial" visual="ligacao" rotuloSalvar="Registrar e próxima" onSaved={…} />`. `onSaved` faz `registrar(rodada, id)`, monta o aviso de destino como `app/fila/formulario.tsx:56-58` faz (destino de `confirmacao.leituraDestino`, depois `avisoDoDestino` de `app/fila/localizar/proxima.ts` só para `funil` e `sem_interesse`), mostra-o no topo da próxima empresa e escolhe a próxima.
   - `Outro número (<N>)` abre `TelefonesEmpresa` na variante `completa`, no lugar, abaixo do número grande. Some quando há um número só.
   - `Ver ficha` abre `DadosEmpresaPainel` com `referencia: { tipo: 'cadastro', empresaId }`, sem sair do modo e sem perder o que está marcado no formulário.
7. `Pular esta empresa`: `pular(rodada, id)` e escolhe a próxima.

- [ ] **Passo 1: testes que falham**

```tsx
// modo.dom.test.tsx (acoes.ts mockado, sessionStorage limpo)
test('mostra a primeira empresa A contatar com número grande, Ligar e 1 de N', ...)  // a[href^="tel:+55"]
test('pula sem telefone quando pedido e conta no progresso', ...)                    // [A sem tel, B] → mostra B, '1 de 2'
test('Registrar e próxima mostra a seguinte e o aviso de Funil quando houver', ...)
test('Pular esta empresa mostra a seguinte sem chamar registrarContatoAcao', ...)
test('procura na página seguinte quando a primeira está toda pulada', ...)            // total 25, página 1 pulada → lê página 2
test('Ver histórico fica desativado com Nenhum contato registrado ainda', ...)
test('Ver histórico (2) abre a linha do tempo', ...)
test('empresa que mudou em outra aba mostra o erro e deixa Pular', ...)               // registrarContatoAcao → { ok:false, motivo:'desatualizada', erro:'…' }
test('recarregar volta para a empresa da vez guardada na rodada', ...)               // rodada com atual = C no sessionStorage → mostra C sem ler páginas
test('Ver ficha abre os dados e mantém o resultado marcado', ...)
test('Outro número só aparece com mais de um telefone', ...)
```

```tsx
// page.test.tsx
test('filtro inválido mostra a mensagem da Localizar e o link de volta', ...)        // searchParams { cnpj: 'abc' }
test('vendedor é exigido', ...)                                                      // padrão de app/fila/localizar/page.test.tsx
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run app/fila/ligacao`. O esperado: FAIL.

- [ ] **Passo 3: implementar, nesta ordem**

1. `acoes.ts`.
2. `page.tsx`.
3. `empresa-foco.tsx` (só apresentação, sem estado de rodada).
4. `modo.tsx`.
5. CSS: no celular (largura menor que 768 px) o quadro `Sobre a empresa` desce, os resultados ficam em duas colunas e a dica das teclas 1 a 4 (`Atalhos do teclado: 1 a 4`, ao lado de `Como foi?`) some.

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2, `npm run test:unit`, `npm run test:inventario` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add app/fila/ligacao tests/inventario-unitario.txt
git commit -m "feat: tela de foco do modo ligação"
```

### Tarefa 4: envio pendente, Sair e fim da rodada

**Arquivos:**
- Modificar: `app/fila/ligacao/modo.tsx`, `app/fila/ligacao/empresa-foco.tsx`
- Criar: `app/fila/ligacao/fim.tsx`
- Testes: `app/fila/ligacao/modo.dom.test.tsx`

**Interfaces:**
- Consome: `contatoPendente`, `descartarRascunhoContato`, `lerSessaoContato` (`src/features/contato/rascunho.ts`); `useGuardaPainelEdicao` (`src/components/crm/guarda-painel-edicao.ts`) ou a guarda de saída que o painel de atendimento usa; `recomecarComPuladas` (Tarefa 1).
- Produz: `FimDaRodada({ registradas, puladas, semTelefone, aoRecomecar, hrefVoltar })`.

**Regras decididas (da spec):**

- Com envio pendente da empresa da vez (`contatoPendente(id)`, lido por `useSyncExternalStore` no evento `crm-contato`, como em `app/fila/atendimento/painel.tsx:22`), `Pular esta empresa` e `Sair` ficam `disabled`. O formulário já mostra `Confirmar envio anterior`.
- Recarregar com envio pendente mostra `rodada.atual`, mesmo que ela não esteja mais em `disponivel`.
- `Pular` com resultado marcado e sem envio chama `descartarRascunhoContato(id)` antes de `pular`.
- `Sair` com resultado marcado e não enviado pede confirmação pela guarda de saída de sempre.
- Sem próxima: `FimDaRodada` com `Você ligou para todas as empresas desta rodada`, as três contagens, `Recomeçar com as puladas` (some quando não há puladas) e `Voltar para Localizar`.

- [ ] **Passo 1: testes que falham**

```tsx
test('com envio pendente, Pular e Sair ficam desativados', ...)
test('recarregar com envio pendente mostra a empresa dele mesmo fora da lista', ...)  // lerPaginaLigacaoAcao não devolve C; rodada.atual = C; sessão de C com envio
test('Pular com resultado marcado descarta o rascunho da empresa', ...)               // lerSessaoContato(id) fica null
test('Sair com resultado marcado pede confirmação', ...)
test('fim da rodada mostra as contagens e Recomeçar com as puladas volta só as puladas', ...)
test('fim sem puladas não mostra Recomeçar com as puladas', ...)
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run app/fila/ligacao/modo.dom.test.tsx`. O esperado: os testes novos FAIL.

- [ ] **Passo 3: implementar**

- [ ] **Passo 4: rodar e ver passar**

Rode `npx vitest run app/fila/ligacao`, `npm run test:unit` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add app/fila/ligacao
git commit -m "feat: envio pendente, saída e fim da rodada no modo ligação"
```

### Tarefa 5: entrada pela Localizar empresas

**Arquivos:**
- Criar: `app/fila/localizar/comecar-ligacao.tsx`, `app/fila/localizar/comecar-ligacao.dom.test.tsx`
- Modificar: `app/fila/localizar/page.tsx` (botão `Modo ligação` nas `acoes` do `CabecalhoPagina`, ao lado de "Voltar às opções")

**Interfaces:**
- Consome: `urlLigacao` (Tarefa 1); `lerPaginaLigacaoAcao` (Tarefa 3) para o total; as listas `nichos` e `bairros` que `prospeccao_pessoal` já devolve.
- Produz: `ComecarLigacao({ filtros, nichos, bairros }: { filtros: FiltrosPessoais; nichos: string[]; bairros: string[] })`: o botão `Modo ligação` (primário, ícone de telefone de `lucide-react`) que abre o painel `Começar modo ligação` num `Dialog` do design system.

**Comportamento:**

- Origem, nicho e bairro começam com os filtros da Localizar. Os outros filtros ativos (`nome`, `cnpj`, `cnae`, `uf`, `cidade`, `cep`, `porte`, `aberturaDe`, `aberturaAte`) aparecem em `Também filtrando por:` com rótulos legíveis e o link `Limpar estes filtros`, que os tira da rodada.
- A cada mudança, o total vem de `lerPaginaLigacaoAcao(filtros, 1)`. Com N > 0: `<N> empresas para ligar, as mais recentes primeiro.` e `Começar <N> ligações` (link para `urlLigacao`). Com 0: `Nenhuma empresa a contatar com esses filtros` e o botão desativado.
- `Pular empresas sem telefone` começa marcado.

- [ ] **Passo 1: testes que falham**

```tsx
test('abre com os filtros da Localizar e o total de A contatar', ...)              // filtros { nicho:'Restaurantes', bairro:'Savassi' }, total 29 → 'Começar 29 ligações'
test('mostra os outros filtros e Limpar estes filtros os tira da URL', ...)          // { porte:'ME' } → 'Também filtrando por:' … ; depois do clique o href não tem porte
test('com zero empresas o botão fica desativado', ...)
test('desmarcar Pular empresas sem telefone muda a URL para semTelefone=incluir', ...)
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run app/fila/localizar/comecar-ligacao.dom.test.tsx`. O esperado: FAIL.

- [ ] **Passo 3: implementar**

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2, `npx vitest run app/fila/localizar`, `npm run test:inventario` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add app/fila/localizar tests/inventario-unitario.txt
git commit -m "feat: botão Modo ligação na Localizar empresas"
```

### Tarefa 6: E2E e documentos

**Arquivos:**
- Criar: `tests/e2e/modo-ligacao.spec.ts`, `tests/e2e/dados-modo-ligacao.ts` (padrão de `dados-ligacao-rapida.ts`)
- Modificar: `docs/db/divida-tecnica.md`; `docs/design/design-system-atual.md` só se a Tarefa 2 ou 3 criou componente em `src/components`

- [ ] **Passo 1: E2E que falha**

Dados: vendedor com, na prospecção, A (a contatar, 2 telefones), B (a contatar, sem telefone), C (a contatar), D (em atendimento), todas no nicho "Restaurantes".

```ts
test('entra pela Localizar com os filtros e vê só A contatar', ...)          // 'Começar 3 ligações'; tela mostra A; D nunca aparece
test('Não atendeu mostra a próxima e pula a sem telefone', ...)              // A → C, progresso '2 de 3' (B contado)
test('Tem interesse mostra o aviso de Funil', ...)                           // em C → 'C… foi para o Funil.' + 'Abrir'
test('Pular e fim da rodada com Recomeçar com as puladas', ...)
test('A registrada não volta ao começar de novo com os mesmos filtros', ...)
```

- [ ] **Passo 2: rodar**

Rode `npm run test:e2e -- tests/e2e/modo-ligacao.spec.ts`. Ajuste só dados e seletores. Se um cenário falhar por comportamento, volte à tarefa dona com um teste que reproduza a falha.

- [ ] **Passo 3: documentos**

`docs/db/divida-tecnica.md`:
- tira a fatia 5 da lista de fatias seguintes e acrescenta à fatia 2: "Não atendeu tira a empresa de A contatar e ela não volta ao modo ligação (decisão de 10/12/2026)";
- registra o que ficou de fora: contadores do dia, contagem de sem telefone no painel de início, "Continuar de onde parei";
- tabela de verificação manual: Ligar pelo celular a partir da tela de foco, Ligar pareado no notebook, teclas 1 a 4 no notebook, tela empilhada no celular.

- [ ] **Passo 4: rodada completa**

Rode `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integracao` e `npm run test:e2e`. O esperado: tudo verde. Anote os números de cada rodada para o PR.

- [ ] **Passo 5: commit**

```bash
git add tests/e2e/modo-ligacao.spec.ts tests/e2e/dados-modo-ligacao.ts docs/db/divida-tecnica.md
git commit -m "test(e2e): modo ligação; dívida e verificação manual"
```
