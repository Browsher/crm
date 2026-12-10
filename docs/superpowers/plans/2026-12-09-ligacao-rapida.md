# Ligação rápida (fatia 1): plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** o número da empresa fica à vista e a um clique de virar ligação, WhatsApp ou cópia em toda tela onde o vendedor decide ligar. Depois de registrar, ele segue para a próxima empresa sem voltar à lista.

**Arquitetura:** a migração `0064` acrescenta `telefones`, `contatoNome` e `whatsappConfirmado` a `empresa_resumos_base`. Os três campos só chegam preenchidos ao gestor e ao vendedor dono do vínculo, e passam por todos os caminhos que já usam os resumos. Um componente único (`TelefonesEmpresa`) usa uma função pura de formato e entra no card, no painel de atendimento, no Meu dia, na Carteira e no Funil. "Registrar e próxima" não cria comando novo: grava pelo formulário de sempre e devolve o vendedor à lista. Ali o `Cartao` da próxima empresa roda o próprio "Iniciar atendimento", com a mesma idempotência.

**Stack:** Next.js 16 App Router (leia `node_modules/next/dist/docs/` antes de mexer em rota), React 19, Postgres com RLS e funções definidoras, Vitest (projetos `unitario` e `integracao`), Playwright (`npm run test:e2e`).

**Spec:** `docs/superpowers/specs/2026-12-07-ligacao-rapida-design.md` (aprovada em 09/12/2026). Leia a spec junto com este plano.

## Restrições globais

- TDD: o teste falha primeiro, sempre. Se a implementação vier antes do vermelho, pare e refaça o vermelho.
- Branch `feat/ligacao-rapida`. Nunca commit na `main`. Não versione os arquivos não rastreados que já estão no repositório (`.artifact-work/`, `.bases/`, `outputs/`, `graphify-out/`, `docs/auditorias/*` etc.).
- `features/` não importa de outra `features/`. O que é comum fica em `src/lib/` ou `src/components/`.
- Migração `db/migracoes/0064_telefones_resumos.sql`: a linha 1 é o único comentário (`-- ver docs/db/0064.md`), dentro de `BEGIN; … COMMIT;`, como na `0063`.
- A autoridade é do banco. A regra de quem vê telefone fica dentro de `empresa_resumos_base`, nunca no TypeScript.
- Telefone guardado: só dígitos, 10 ou 11, sem o 55.
- Links: `tel:+55<DDD><número>` e `https://wa.me/55<DDD><número>` (o WhatsApp abre em nova aba, com `rel="noopener noreferrer"`).
- Textos fixos da interface, exatamente assim: `Ligar`, `WhatsApp`, `Copiar`, `Copiado`, `Sem telefone cadastrado`, `mais 1 número` / `mais N números`, `WhatsApp confirmado` (rótulo acessível do selo ✓WA), `Contato: <nome>`, `Escolha o que aconteceu`, `Registrar e próxima`, `Fim desta página`, `Continuar`, `<Nome> foi para o Funil.` e `<Nome> foi para Sem interesse.`, cada um seguido do link `Abrir`.
- Alvos de toque com pelo menos 44 px e o retorno de toque do design system (fatia `2026-12-02-retorno-de-toque`).
- Depois de acrescentar teste unitário: `npm run test:inventario`, e o `tests/inventario-unitario.txt` vai junto no commit.
- Rodada longa parada sem motivo: antes de culpar o código, confira a suspensão do Windows (Kernel-Power 506/507).

## Pontos de atenção na revisão

1. **Número com máscara ou com 55 nas entregas do Google** (`"+55 (11) 98888-7777"`). O esperado: vira `11988887777` e não repete o principal. Teste na Tarefa 1.
2. **Cópia negada pelo navegador** (contexto inseguro ou permissão). O esperado: aparece "Não foi possível copiar. Selecione o número e copie manualmente." e nada quebra. Teste na Tarefa 3.
3. **Rascunho salvo antes desta fatia** com `tipo: 'nao_liguei'`, e rascunho novo com `tipo: ''` restaurado da sessão. O esperado: os dois são lidos, o antigo continua com a escolha, e o novo não é tratado como erro de sessão. Teste na Tarefa 6.
4. **A próxima empresa mudou entre abrir o painel e clicar** (outro vendedor pegou, ou ela foi para o Funil). O esperado: nada é iniciado e o card dela mostra o mesmo erro de quando o vendedor clica numa ação desatualizada (`textoDoMotivo`); se ela saiu da página relida, a lista mostra "Esta empresa não está mais disponível para atendimento." Teste na Tarefa 7.
5. **O painel foi aberto sem ordem guardada** (link colado, recarga, ou aba nova) e o pedido de próxima é lido duas vezes (Strict Mode, refresh). O esperado: sem ordem, "Registrar e próxima" leva a "Fim desta página"; o pedido é consumido uma vez só e não inicia duas empresas. Testes na Tarefa 7.

---

### Task 1: migração 0064, telefones, contato e selo nos resumos

**Arquivos:**
- Criar: `db/migracoes/0064_telefones_resumos.sql`, `docs/db/0064.md`
- Criar: `tests/integracao/telefones-resumos.test.ts`
- Modificar: `docs/db/fundacao.md` (a seção dos resumos ganha os três campos e a regra de quem lê)

**Interfaces:**
- Produz: `empresa_resumos_base(uuid[])` devolve, em `dados`, `telefones` (jsonb array de texto), `contatoNome` (texto ou null) e `whatsappConfirmado` (texto ou null). Como `empresa_atendimento_resumos`, `empresas_resumos_ler`, `gestor_empresas_resumos_ler` e `empresa_detalhes_ler` partem dela, todos levam os campos sem mudança própria.
- Produz: `prospeccao_pessoal` inclui as chaves `telefones`, `contatoNome` e `whatsappConfirmado` em cada empresa.
- Produz (auxiliares, `LANGUAGE sql STABLE SET search_path = ''`, `REVOKE EXECUTE … FROM PUBLIC`, sem `GRANT`):
  - `empresa_telefones_lista(p_empresa uuid, p_vendedor uuid) RETURNS jsonb`
  - `empresa_whatsapp_confirmado(p_empresa uuid, p_vendedor uuid) RETURNS text`

- [ ] **Passo 1: escrever os testes de integração que falham**

Siga `tests/integracao/empresas-resumos.test.ts` (fixtures `cenarioAtendimento` e `vincularEmpresaTeste`). Para montar entregas do Google, copie a inserção de `google_planejamento` e `google_resultado` de `tests/integracao/entrega-exclusiva.test.ts`. Use um helper `ler(ids, usuario)` que chama `empresas_resumos_ler` e um `lerGestor(ids)` que chama `gestor_empresas_resumos_ler`.

```ts
test('dono recebe a lista sem repetição, principal primeiro, depois cadastrais, depois Google mais recente', async () => {
  // empresa.telefone='1133334444', contato_nome='Maria'
  // empresa_dados_cadastrais.telefones=['1133334444','11977776666']
  // entrega Google do vendedor (antiga): dados.telefone='+55 (11) 98888-7777', canais_verificados=['whatsapp']
  // entrega Google do vendedor (recente): dados.telefones=['11955554444','123']
  const [e] = (await ler([id])).empresas!
  expect(e.telefones).toEqual(['1133334444','11977776666','11955554444','11988887777'])
  expect(e.contatoNome).toBe('Maria')
  expect(e.whatsappConfirmado).toBe('11988887777')
})
test('entrega antiga sem lote e validada também confirma WhatsApp', async () => {
  // google_resultado com lote_id NULL, dados.validado=true, canais_verificados='{}'
  expect((await ler([id])).empresas![0].whatsappConfirmado).toBe('11999990601')
})
test('gestor recebe os três campos', async () => {
  expect((await lerGestor([id])).empresas![0].telefones).toEqual(['1133334444'])
})
test('a base esvazia os três campos para quem não é gestor nem dono', async () => {
  // Nenhuma função de vendedor entrega resumo de empresa alheia hoje; a máscara é a segunda trava.
  // Empresa vinculada a c.outroId, com telefone, contato_nome e entrega Google confirmada.
  // Uma consulta só, como em atendimento-vinculo.test.ts:77:
  const [{ dados }] = await banco.sql<{dados:Record<string,unknown>}>(`WITH identidade AS MATERIALIZED (SELECT set_config('app.usuario_id',$1,true))
    SELECT r.dados FROM identidade, empresa_resumos_base(ARRAY[$2::uuid]) r`, [c.vendedorId, alheia])
  expect(dados).toMatchObject({ telefones: [], contatoNome: null, whatsappConfirmado: null })
  // E o mesmo com $1 = c.outroId devolve os dados preenchidos (controle positivo).
})
test('entrega do Google de outro vendedor não entra na lista do dono', async () => {
  // google_planejamento.vendedor_id=c.outroId, mesma empresa, dados.telefone='11911112222'
  expect((await ler([id])).empresas![0].telefones).not.toContain('11911112222')
})
test('prospeccao_pessoal traz os três campos na linha da empresa', async () => {
  const r = await banco.comoUsuario(c.vendedorId, async sql => (await sql<{r:{empresas:Record<string,unknown>[]}}>("SELECT prospeccao_pessoal('{}'::jsonb) r")).linhas[0].r)
  expect(r.empresas.find(e => e.id === id)).toMatchObject({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
})
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run --project integracao tests/integracao/telefones-resumos.test.ts`. O esperado: FAIL, porque `telefones` vem `undefined`.

- [ ] **Passo 3: escrever a migração**

Em `0064_telefones_resumos.sql`:

- **`empresa_telefones_lista`:** junte as fontes com a ordem `(fonte, posição)`:
  - fonte 1 é `empresa.telefone`;
  - fonte 2 é `empresa_dados_cadastrais.telefones`, na ordem do array (`WITH ORDINALITY`);
  - fonte 3 são `google_resultado.dados->>'telefone'` e `dados->'telefones'` das entregas `situacao='entregue'` cujo `google_planejamento.vendedor_id = p_vendedor`, por `entregue_em DESC, id`.

  Normalize cada número com `regexp_replace(x,'\D','','g')`. Corte o `55` inicial quando o resultado tiver 12 ou 13 dígitos. Fique só com 10 ou 11 dígitos. Remova a repetição mantendo a primeira ocorrência e devolva `jsonb_agg` ordenado (`'[]'` quando vazio).
- **`empresa_whatsapp_confirmado`:** número normalizado da entrega mais recente do vendedor em que `'whatsapp' = ANY(canais_verificados)` ou `(lote_id IS NULL AND dados->>'validado'='true')`, e que sobrevive à normalização. Senão, `NULL`.
- **`CREATE OR REPLACE empresa_resumos_base`:** recrie com o corpo da `0060:165-209` e só uma diferença: três chaves a mais no `jsonb_build_object`, todas sob `CASE WHEN public.eh_gestor() OR v.vendedor_id = public.usuario_atual() THEN … END`:
  - `telefones`: o `ELSE` devolve `'[]'::jsonb`;
  - `contatoNome`: `e.contato_nome`, com `ELSE NULL`;
  - `whatsappConfirmado`: o `ELSE` devolve `NULL`.

  O vendedor passado às auxiliares é `v.vendedor_id`.
- **`CREATE OR REPLACE prospeccao_pessoal`:** recrie com o corpo da `0060:223-306` e só uma diferença: o CTE `resumo` ganha `s.dados->'telefones' telefones, s.dados->>'contatoNome' AS "contatoNome", s.dados->>'whatsappConfirmado' AS "whatsappConfirmado"`.
- Repita os `REVOKE` e `GRANT` das funções recriadas como estavam na `0060`.

- [ ] **Passo 4: rodar e ver passar**

Rode o mesmo comando do Passo 2: PASS. Depois rode `npm run test:integracao`: tudo verde, inclusive `empresas-resumos.test.ts` e o `checar.ts` das migrações.

- [ ] **Passo 5: documentar**

`docs/db/0064.md` no formato da `0063.md`:
- por que mudou (o vendedor liga para muitos números, e o número da entrega do Google sumia quando a empresa já existia);
- a regra de leitura (gestor ou dono, senão vazio);
- a ordem e a normalização;
- o selo;
- que nada muda em dados;
- verificação (o arquivo de teste).

Em `fundacao.md`, acrescente uma linha na seção dos resumos.

- [ ] **Passo 6: commit**

```bash
git add db/migracoes/0064_telefones_resumos.sql docs/db/0064.md docs/db/fundacao.md tests/integracao/telefones-resumos.test.ts
git commit -m "feat(db): resumos trazem telefones, contato e selo de WhatsApp (0064)"
```

### Task 2: os campos chegam à tela por todos os caminhos

**Arquivos:**
- Modificar: `src/lib/empresa-visual.ts:6-10,32-34`, `src/lib/prospeccao-pessoal.ts:6`, `src/lib/agenda-atendimento.ts:4-20`, `src/server/atendimento/consulta.ts:79-83`
- Modificar: `src/features/funil/consulta.ts:127-133`, `app/funil/acoes.ts:27`, `app/funil/modal.tsx:100,344-352,435`
- Testes: `src/lib/empresa-visual.test.ts` (crie se não existir), `tests/integracao/telefones-resumos.test.ts` (acrescente)

**Interfaces:**
- Consome: os campos da Tarefa 1.
- Produz:
  - `ResumoEmpresa` ganha `telefones?: string[]; contatoNome?: string | null; whatsappConfirmado?: string | null`. São opcionais de propósito: o card só mostra telefones quando o campo veio dos resumos.
  - `EmpresaPessoal` ganha os três (por `Pick` de `ResumoEmpresa`).
  - `EmpresaComigo` ganha `telefones: string[]` e `whatsappConfirmado: string | null`, tirados de `empresa?.telefones ?? []` e `empresa?.whatsappConfirmado ?? null`. `telefone` continua, por compatibilidade.
  - `lerTelefonesNegociacao(usuarioId: string, id: string): Promise<{ telefones: string[]; contatoNome: string | null; whatsappConfirmado: string | null } | null>` substitui `lerTelefoneNegociacao`. Lê `empresas_resumos_ler(ARRAY[n.empresa_id])->'empresas'->0` com o mesmo `ORIGEM` e `FILTRO_ATIVA`.
  - `telefonesAcao(id)` substitui `telefoneAcao(id)`.

- [ ] **Passo 1: escrever os testes que falham**

```ts
// src/lib/empresa-visual.test.ts
test('resumoEmpresa preserva telefones, contato e selo', () => {
  const r = resumoEmpresa({ ...base, telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
  expect(r).toMatchObject({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
})
// tests/integracao/telefones-resumos.test.ts
test('lerEmpresasAtendimento devolve a lista de telefones', async () => {
  const r = await lerEmpresasAtendimento(c.vendedorId)
  expect(r.ok && r.linhas.find(l => l.id === id)?.telefones).toEqual(['1133334444','11977776666'])
})
test('Funil devolve a lista, o contato e o selo da negociação', async () => {
  expect(await lerTelefonesNegociacao(c.vendedorId, negociacaoId)).toEqual({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
  expect(await lerTelefonesNegociacao(c.outroId, negociacaoId)).toBeNull()
})
```

Para criar a negociação, use o helper que `tests/integracao/funil*.test.ts` já usa.

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/lib/empresa-visual.test.ts`, depois `npx vitest run --project integracao tests/integracao/telefones-resumos.test.ts`. O esperado: FAIL.

- [ ] **Passo 3: implementar**

Ajuste os tipos e `resumoEmpresa()` (copia os três campos só quando definidos, para não criar `undefined` explícito em JSON). Em `lerEmpresasAtendimento`, mapeie os campos. Troque a leitura do Funil.

No `modal.tsx`, o estado `telefone` passa a guardar o objeto. "Não disponível" continua sendo `null`. Por ora, renderize a lista como texto: o componente entra na Tarefa 4.

- [ ] **Passo 4: rodar e ver passar**

Rode os dois comandos do Passo 2, depois `npm run typecheck` e `npm run test:unit`. O esperado: tudo verde.

- [ ] **Passo 5: commit**

```bash
git add src/lib src/server/atendimento/consulta.ts src/features/funil/consulta.ts app/funil tests/integracao/telefones-resumos.test.ts tests/inventario-unitario.txt
git commit -m "feat: telefones dos resumos chegam ao card, Meu dia, Carteira e Funil"
```

### Task 3: formato do número e componente Telefones da empresa

**Arquivos:**
- Criar: `src/lib/telefone.ts`, `src/lib/telefone.test.ts`
- Criar: `src/components/crm/telefones-empresa.tsx`, `src/components/crm/telefones-empresa.module.css`, `src/components/crm/telefones-empresa.dom.test.tsx`
- Modificar: `app/design/galeria.tsx` (exemplo das duas variantes e do vazio), `app/design/galeria.test.tsx`, `docs/design/design-system-atual.md`

**Interfaces:**
- Produz:
  - `type LinkTelefone = { digitos: string; texto: string; tel: string; whatsapp: string }`
  - `linkTelefone(bruto: string): LinkTelefone | null`: normaliza como a SQL da Tarefa 1 (tira o que não é dígito e o `55` quando há 12 ou 13 dígitos). Devolve `null` fora de 10 ou 11 dígitos. `texto` reaproveita `telefoneEmpresa` de `empresa-visual.ts`.
  - `TelefonesEmpresa(props: { telefones: string[]; contatoNome?: string | null; whatsappConfirmado?: string | null; variante: 'compacta' | 'completa' }): JSX.Element`

- [ ] **Passo 1: escrever os testes que falham**

```ts
// src/lib/telefone.test.ts
test('fixo de 10 dígitos', () => expect(linkTelefone('1133334444')).toEqual({ digitos: '1133334444', texto: '(11) 3333-4444', tel: 'tel:+551133334444', whatsapp: 'https://wa.me/551133334444' }))
test('celular de 11 dígitos com máscara e 55', () => expect(linkTelefone('+55 (11) 98888-7777')?.tel).toBe('tel:+5511988887777'))
test('inválido devolve null', () => { for (const x of ['', '123', '119888877771234', 'abc']) expect(linkTelefone(x)).toBeNull() })
```

```tsx
// src/components/crm/telefones-empresa.dom.test.tsx (jsdom, padrão de card-empresa.dom.test.tsx)
test('completa mostra todos com Ligar, WhatsApp e Copiar, contato e selo', ...)
  // links: a[href="tel:+551133334444"], a[href="https://wa.me/5511988887777"][target="_blank"]
  // texto 'Contato: Maria'; o selo tem aria-label 'WhatsApp confirmado' só no número igual a whatsappConfirmado
test('compacta mostra o principal e "mais 2 números", que abre a lista no card', ...)
  // antes: 1 número visível; botão 'mais 2 números' com aria-expanded=false; depois do clique: 3 números e aria-expanded=true
test('lista vazia ou só inválidos mostra "Sem telefone cadastrado"', ...)
test('Copiar escreve o texto formatado e anuncia "Copiado" por 2 s', ...)
  // vi.useFakeTimers(); navigator.clipboard.writeText mockado; role=status com 'Copiado'; após 2000 ms o status volta a ''
test('Copiar sem permissão mostra a alternativa manual', ...)
  // writeText rejeita → status 'Não foi possível copiar. Selecione o número e copie manualmente.'
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/lib/telefone.test.ts src/components/crm/telefones-empresa.dom.test.tsx`. O esperado: FAIL, porque o módulo não existe.

- [ ] **Passo 3: implementar**

Componente cliente. Os números passam por `linkTelefone`, e os nulos são descartados.

- Cada linha tem três ações: `BotaoLink` ou `a` para Ligar e WhatsApp, e `Button` para Copiar. O nome acessível de cada ação inclui o número, por exemplo `Ligar para (11) 3333-4444`.
- Uma única região `role="status"` por componente.
- Na compacta, um botão de alternância `mais N números`, com `aria-expanded` e `aria-controls`.
- No CSS, 44 px mínimos e as classes de retorno de toque que o design system já usa nos botões.

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2 e `app/design/galeria.test.tsx`. O esperado: PASS.

- [ ] **Passo 5: documentar e commitar**

Em `design-system-atual.md`, acrescente a entrada do componente: variantes, vazio, cópia e selo.

```bash
git add src/lib/telefone* src/components/crm/telefones-empresa* app/design docs/design/design-system-atual.md tests/inventario-unitario.txt
git commit -m "feat: componente Telefones da empresa com Ligar, WhatsApp e Copiar"
```

### Task 4: o componente nas telas

**Arquivos:**
- Modificar: `src/components/crm/card-empresa.tsx` e `card-empresa.dom.test.tsx`
- Modificar: `app/meu-dia/painel.tsx:162-170` e o teste DOM ou unitário do Meu dia que já cobre a linha
- Modificar: `app/carteira/lista.tsx` e o teste da lista
- Modificar: `app/funil/modal.tsx:434-435`

**Interfaces:**
- Consome: `TelefonesEmpresa` (Tarefa 3), os campos da Tarefa 2.

**Regra do card:** mostra `TelefonesEmpresa variante="compacta"` logo abaixo do nome e da situação somente quando `e.referencia.tipo === 'cadastro' && e.telefones !== undefined && e.situacao !== 'indisponivel' && e.situacao !== 'arquivada'`. Assim, o card da busca salva e o de empresa de outro vendedor ficam sem telefone. O par `dt`/`dd` "Atividade" sai do card.

- [ ] **Passo 1: escrever os testes que falham**

```tsx
// card-empresa.dom.test.tsx
test('card de cadastro mostra o telefone principal e não mostra Atividade', ...)
  // empresa com telefones ['1133334444'] → a[href="tel:+551133334444"]; host.textContent não contém 'Atividade'
test('card da busca salva e card indisponível não mostram telefones', ...)
  // referencia tipo 'busca' com telefones definidos → nenhum a[href^="tel:"]; situacao 'indisponivel' → idem
// Meu dia: a linha mostra o principal e a última nota em uma linha (ultimoContato.nota)
// Carteira: o card do cliente mostra o principal junto de 'Contato: <nome>'
```

Ajuste o teste existente que espera `'Não informado'` só se ele dependia de Atividade: CNAE e CNPJ continuam "Não informado".

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/components/crm/card-empresa.dom.test.tsx` e os testes do Meu dia e da Carteira. O esperado: FAIL.

- [ ] **Passo 3: implementar**

No Meu dia, ponha o componente entre a identidade e o próximo passo. A última nota vem de `ultimoContato`: corte em 80 caracteres com reticências, precedido da data no formato `dd/mm`.

Na Carteira, o componente substitui a linha solta do contato. No Funil, use `variante="completa"` no lugar de `Telefone: <strong>…`.

- [ ] **Passo 4: rodar e ver passar**

Rode os mesmos testes do Passo 2 e depois `npm run test:unit`. O esperado: PASS.

- [ ] **Passo 5: commit**

```bash
git commit -am "feat: telefones à vista no card, Meu dia, Carteira e Funil"
```

### Task 5: painel de atendimento com telefones e última nota no topo

**Arquivos:**
- Modificar: `app/fila/formulario.tsx` (ordem), `app/fila/formulario.dom.test.tsx`

**Interfaces:**
- Consome: `TelefonesEmpresa`, `Contato` (`src/features/contato/historico.ts:4`, a lista já vem por `criado_em DESC`).
- Produz: `UltimaNota({ contato }: { contato: Contato }): JSX.Element` no mesmo arquivo. Mostra `dd/mm/aaaa`, a nota cortada em 140 caracteres e, se houver, `Próximo passo: <texto>`.

Ordem dentro de `Formulario`:

1. `TelefonesEmpresa variante="completa"` (com `empresa.telefones ?? []`, `contatoNome` e `whatsappConfirmado`);
2. `UltimaNota` de `contatos[0]`, se houver;
3. a seção "Registrar atendimento";
4. `LinhaDoTempo`.

O botão "Dados da empresa" do painel continua onde está.

- [ ] **Passo 1: teste que falha**

```tsx
test('painel mostra telefones, última nota, formulário e histórico nessa ordem', ...)
  // índices no DOM: a[href^="tel:"] < texto da última nota < section[aria-label="Registrar atendimento"] < LinhaDoTempo
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run app/fila/formulario.dom.test.tsx`. O esperado: FAIL.

- [ ] **Passo 3: implementar**

- [ ] **Passo 4: rodar e ver passar**

Rode o teste do Passo 2, `app/fila/pos-registro.dom.test.tsx` e `app/fila/atendimento/*.test.tsx`. O esperado: PASS.

- [ ] **Passo 5: commit**

```bash
git commit -am "feat: painel de atendimento abre com telefones e última nota"
```

### Task 6: formulário da Prospecção sem resultado pré-marcado

**Arquivos:**
- Modificar: `src/features/contato/rascunho.ts:3-12,27`, `src/features/contato/formulario.tsx:38,135-146` e o markup das opções
- Testes: `src/features/contato/rascunho.test.ts`, `src/features/contato/formulario.dom.test.tsx` (crie ou estenda o que existe)

**Interfaces:**
- Produz:
  - `RascunhoContato.tipo: TipoContato | ''`.
  - `rascunhoInicial(false)` devolve `tipo: ''`. `rascunhoInicial(true)` continua `'acompanhamento'`, e por isso Funil e Carteira não mudam.
  - `decodificarSessaoContato` aceita `''` como tipo.
  - No formulário, o valor inicial passa a `tipoInicial ?? ''`.
- **Decisão:** `ficha-legada.tsx` (Carteira "Em prospecção") também usa `rascunhoInicial(false)`. Ela também começava em "Não liguei", então também passa a começar sem escolha. Registre isso no PR.

- [ ] **Passo 1: testes que falham**

```ts
test('rascunho inicial da Prospecção não tem tipo', () => expect(rascunhoInicial(false).tipo).toBe(''))
test('rascunho com posse continua em acompanhamento', () => expect(rascunhoInicial(true).tipo).toBe('acompanhamento'))
test('sessão com tipo vazio e sessão antiga com nao_liguei são lidas sem erro', () => {
  expect(decodificarSessaoContato(JSON.stringify({ valor: { tipo: '', nota: '', proximoPasso: '', proximoPassoData: '' } })).erro).toBeUndefined()
  expect(decodificarSessaoContato(JSON.stringify({ valor: { tipo: 'nao_liguei', nota: '', proximoPasso: '', proximoPassoData: '' } })).valor?.tipo).toBe('nao_liguei')
})
test('rascunhoAlterado compara com o ponto de partida sem escolha', () => expect(rascunhoAlterado({ tipo: 'nao_liguei', nota: '', proximoPasso: '', proximoPassoData: '' })).toBe(true))
// DOM: nenhum radio marcado; botão Registrar disabled com aria-describedby apontando para 'Escolha o que aconteceu'; marcar um tipo habilita
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run src/features/contato`. O esperado: FAIL.

- [ ] **Passo 3: implementar**

O submit fica desativado quando `atual.tipo === ''`, e a dica `Escolha o que aconteceu` aparece ao lado dos botões. `somenteConfirmacao` não muda. Ajuste os testes antigos que esperavam "Não liguei" marcado: eles afirmavam a regra antiga, e devem afirmar a nova.

- [ ] **Passo 4: rodar e ver passar**

Rode `npm run test:unit` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git commit -am "feat: formulário da Prospecção começa sem resultado marcado"
```

### Task 7: Registrar e próxima

**Arquivos:**
- Criar: `app/fila/localizar/proxima.ts`, `app/fila/localizar/proxima.test.tsx`
- Modificar: `src/features/contato/formulario.tsx` (segundo botão de envio), `app/fila/formulario.tsx` (`concluir`), `app/fila/atendimento/painel.tsx` (prop `comProxima`), `app/fila/localizar/@atendimento/(.)atendimento/[id]/page.tsx` (passa `comProxima`), `app/fila/cartao.tsx` (consome o pedido), `app/fila/localizar/pessoal.tsx` (guarda a ordem e mostra "Fim desta página")
- Testes: `app/fila/localizar/pessoal.dom.test.tsx`, `app/fila/formulario.dom.test.tsx`, `app/fila/cartao.test.tsx`

**Interfaces:**
- Produz (`proxima.ts`, puro + `sessionStorage` com `try/catch`):

```ts
export type ItemOrdem = { empresaId: string; tipo: 'iniciar' | 'continuar' }
export type OrdemPagina = { consulta: string; itens: ItemOrdem[] }       // consulta = urlPessoal(filtros, pagina, true)
export type AvisoDestino = { texto: string; href: string }
export type PedidoProxima = { consulta: string; empresaId: string | null; aviso: AvisoDestino | null } // null = fim da página
export function ordemDaPagina(empresas: ResumoEmpresa[], consulta: string): OrdemPagina  // usa acaoEmpresa; só iniciar|continuar
export function proximaDaOrdem(ordem: OrdemPagina | null, atual: string): ItemOrdem | null  // item depois de `atual`; null sem ordem ou sem atual
export function destinoContinuar(acionaveis: number, pagina: number, total: number): 'ficar' | 'seguinte' // 'seguinte' só se 0 acionáveis e pagina*20<total
export function guardarOrdem(o: OrdemPagina): void; export function lerOrdem(): OrdemPagina | null
export function pedirProxima(p: PedidoProxima): void
export function consumirPedido(consulta: string): PedidoProxima | null  // lê e remove; só devolve se a consulta bate
export function avisoDoDestino(nome: string, destino: { tipo: 'funil'; negociacaoId: string } | { tipo: 'sem_interesse' }, filtros: FiltrosPessoais): AvisoDestino
```

As chaves de `sessionStorage` são `crm:ordem-localizar:v1` e `crm:proxima-localizar:v1`.

- Produz (formulário): `FormularioContato` ganha `rotuloSeguir?: string`. Quando presente, renderiza um segundo `<Button type="submit" name="seguir" value="1">` com o mesmo `disabled` do Registrar. A action passa a ler `formData.get('seguir') === '1'`, e `ConfirmacaoContato` ganha `seguir: boolean`.
- Produz (Formulario de `app/fila`): `lateral.aoSalvarEProxima?: (aviso: AvisoDestino | null) => void`. Quando a confirmação tem `seguir` e a função existe, `concluir` chama a função e não navega.

**Fluxo decidido:**

1. **Guardar a ordem.** Em `pessoal.tsx`, a ordem da página é guardada no clique que abre o painel: `ContextoOrdemLocalizar`, que o `Cartao` chama antes de `router.push(urlAtendimentoLateral…)`.
2. **Registrar e próxima no painel.** Com `comProxima`, o painel passa `rotuloSeguir="Registrar e próxima"`. Ao salvar com `seguir`, ele calcula `proximaDaOrdem(lerOrdem(), empresaId)`, grava `pedirProxima({ consulta, empresaId: proxima?.empresaId ?? null, aviso })` e fecha com `guarda.concluir(() => router.replace(consulta, { scroll: false }))`.
3. **Começar a próxima.** No `Cartao`, um efeito roda uma vez por montagem (protegido por `useRef`). Se `consumirPedido(consultaAtual)` aponta para este `empresa.id`:
   - se `acaoEmpresa(empresa)` é `iniciar` ou `continuar`, chama `acionar(acao)`. É o mesmo caminho do clique, com a mesma chave idempotente e o mesmo `sessionStorage`.
   - se a ação mudou, mostra o erro do clique desatualizado (`textoDoMotivo`: `sem_permissao` se outro vendedor pegou, `desatualizada` no resto)
   - O aviso do pedido vai para o painel seguinte pelo `avisoAtualizacao` que o painel já renderiza no topo.
4. **Fim da página.** Com `empresaId: null`, `pessoal.tsx` mostra, acima dos cartões, o aviso (se houver) e o bloco `Fim desta página` com o botão `Continuar`. O botão faz `router.refresh()`. Quando os dados novos chegam, se `destinoContinuar(...) === 'seguinte'`, faz `router.push(urlPessoal(filtros, pagina + 1, true))`.
5. **Falhas.** Se o registro falha, `onSaved` não é chamado e nada avança. Se o início da próxima falha, o erro aparece no card pelo caminho normal de `acionar`.

- [ ] **Passo 1: testes que falham**

```ts
// proxima.test.tsx
test('ordemDaPagina guarda só iniciar e continuar, na ordem da página', ...)   // a_contatar, em_negociacao, atendimento, sem_interesse, indisponivel → [iniciar, continuar]
test('proximaDaOrdem devolve o seguinte e null no último, sem ordem ou sem o atual', ...)
test('destinoContinuar fica quando ainda há acionáveis e segue só com 0 e página seguinte', () => {
  expect(destinoContinuar(2, 1, 45)).toBe('ficar'); expect(destinoContinuar(0, 1, 45)).toBe('seguinte'); expect(destinoContinuar(0, 3, 45)).toBe('ficar')
})
test('consumirPedido devolve uma vez e ignora outra consulta', ...)
test('avisoDoDestino', () => expect(avisoDoDestino('SANTA SECURITY', { tipo: 'funil', negociacaoId: 'n1' }, {})).toEqual({ texto: 'SANTA SECURITY foi para o Funil.', href: '/funil?negociacao=n1' }))
```

```tsx
// formulario.dom.test.tsx: com rotuloSeguir, o segundo botão existe, nasce desativado e, ao enviar por ele, onSaved recebe seguir=true; sem rotuloSeguir, não existe
// cartao.test.tsx: com pedido para este id e ação iniciar, chama iniciarAtendimentoAcao uma vez (render duplo em StrictMode); com ação 'funil', mostra o erro do clique desatualizado e não chama
// pessoal.dom.test.tsx: pedido com empresaId null mostra 'Fim desta página', o aviso com link 'Abrir' e o botão 'Continuar'
```

- [ ] **Passo 2: rodar e ver falhar**

Rode `npx vitest run app/fila/localizar/proxima.test.tsx app/fila/formulario.dom.test.tsx app/fila/cartao.test.tsx app/fila/localizar/pessoal.dom.test.tsx`. O esperado: FAIL.

- [ ] **Passo 3: implementar, nesta ordem**

1. `proxima.ts`.
2. O segundo botão no formulário.
3. `concluir`.
4. O painel e a página interceptada.
5. A ordem e o fim da página em `pessoal.tsx`.
6. O consumo no `Cartao`.

`AtendimentoNaLista` e `busca-dialogo.tsx` não recebem `comProxima`.

- [ ] **Passo 4: rodar e ver passar**

Rode os testes do Passo 2, `npm run test:unit` e `npm run typecheck`. O esperado: verdes.

- [ ] **Passo 5: commit**

```bash
git add app/fila src/features/contato tests/inventario-unitario.txt
git commit -m "feat: Registrar e próxima no painel da Localizar empresas"
```

### Task 8: E2E, documentos de operação e dívida

**Arquivos:**
- Criar: `tests/e2e/ligacao-rapida.spec.ts`, `tests/e2e/dados-ligacao-rapida.ts` (padrão de `dados-fila-visual.ts` e `fila-visual.spec.ts`)
- Criar: `docs/operacao/ligar-pelo-notebook.md`
- Modificar: `docs/db/divida-tecnica.md`

- [ ] **Passo 1: E2E que falha**

Dados: uma página de Localizar com, nesta ordem, A (a contatar, 2 telefones), B (em negociação), C (a contatar), D (em atendimento), e um cliente da Carteira com retorno no Meu dia.

```ts
test('Registrar e próxima salva, pula o que não é atendimento e abre a seguinte', ...)
  // inicia A; formulário sem escolha e 'Registrar e próxima' desativado; escolhe 'Não atendeu'; clica
  // painel de C aberto (B pulado); C passou a 'Em atendimento'; o histórico de A tem o contato
test('resultado que leva ao Funil mostra o aviso com link e segue', ...)   // registra C com retorno combinado → 'C… foi para o Funil.' + 'Abrir'; painel de D
test('no fim da página, Continuar relê a mesma página', ...)               // em D, Registrar e próxima → 'Fim desta página'; Continuar mantém página 1
test('o número aparece no Meu dia e na Carteira com Ligar e WhatsApp', ...)  // a[href^="tel:+55"], a[href^="https://wa.me/55"]
```

- [ ] **Passo 2: rodar e ver falhar antes do ajuste de dados, e passar depois**

Rode `npm run test:e2e -- tests/e2e/ligacao-rapida.spec.ts`. Ajuste somente os dados e os seletores: o comportamento já foi feito nas tarefas anteriores. Se um cenário falhar por comportamento, volte à tarefa dona com um teste que reproduza a falha.

- [ ] **Passo 3: documentos**

- `ligar-pelo-notebook.md`: parear o celular da empresa no "Vincular ao Celular" do Windows (Configurações › Bluetooth e dispositivos › Celular), permitir chamadas, e escolher o app como padrão para `tel:`. Diga o que fazer sem pareamento (Copiar ou WhatsApp).
- `divida-tecnica.md`:
  - a pergunta do Banco (o vendedor pode ver o telefone de empresa de outro vendedor? Gatilho: um vendedor ligar para cliente que outro já atende);
  - Funil e Carteira ainda começam em "acompanhamento" (fatia 4);
  - as fatias 2 a 5 como itens;
  - a tabela de verificação manual: ligar pelo celular, ligar pareado, WhatsApp no notebook, WhatsApp no celular, Copiar.

- [ ] **Passo 4: rodada completa**

Rode `npm run lint`, `npm run typecheck`, `npm run test:unit`, `npm run test:integracao` e `npm run test:e2e`. O esperado: tudo verde. Anote os números de cada rodada para o PR.

- [ ] **Passo 5: commit**

```bash
git add tests/e2e/ligacao-rapida.spec.ts tests/e2e/dados-ligacao-rapida.ts docs/operacao/ligar-pelo-notebook.md docs/db/divida-tecnica.md
git commit -m "test(e2e): ligação rápida; docs de operação e dívida"
```
