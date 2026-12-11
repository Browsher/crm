# Tentativas que não se perdem (fatia 2): plano de implementação

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendada) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas (`- [ ]`) para acompanhar.

**Objetivo:** nenhuma tentativa do vendedor se perde.
- O número ruim fica riscado para todos.
- Cada tentativa guarda o número e o canal usados.
- Existe o resultado "Mandei mensagem no WhatsApp".
- O retorno pode ter hora.
- O "não atendeu" volta sozinho para o Meu dia.
- O card e o painel mostram quantas tentativas já houve.

**Arquitetura:** a migração `0065` é a única da fatia e cresce nas Tarefas 1 a 4. O banco de teste é recriado a cada rodada, então editar a mesma migração entre tarefas não deixa resto. Ela faz quatro coisas:
- dá ao `contato` os campos `telefone`, `canal` e `proximo_passo_hora`;
- aceita o tipo `mensagem_enviada`;
- cria o registro de eventos `telefone_marcacao`, com funções definidoras para marcar e desfazer;
- recria `empresa_resumos_base` com as chaves novas, mascaradas pela mesma regra da 0064.

O "tentar de novo" é uma função de leitura (`atendimento_tentar_de_novo`) usada só no caminho do Meu dia. Um espelho em TypeScript (`src/lib/tentativas.ts`) calcula a mesma data para o aviso do formulário, e um teste de integração prende os dois juntos.

**Stack:** Next.js 16 App Router (leia `node_modules/next/dist/docs/` antes de mexer em rota ou em server action), React 19, Postgres com RLS e funções definidoras, Vitest (projetos `unitario` e `integracao`), Playwright (`npm run test:e2e`).

**Spec:** `docs/superpowers/specs/2026-12-10-tentativas-design.md` (aprovada em 10/12/2026). Leia a spec junto com este plano.

## Restrições globais

- **TDD:** o teste falha primeiro, sempre. Se a implementação vier antes do vermelho, pare e refaça o vermelho.
- **Onde trabalhar:** worktree `C:\Users\ADM\projetos\crm\.claude\worktrees\tentativas`, branch `feat/tentativas`. Nunca commit na `main`, e nunca mexa no checkout principal (`C:\Users\ADM\projetos\crm`), que outra sessão está usando.
- **Fronteira de pastas:** `features/` não importa de outra `features/`. O que é comum fica em `src/lib/`, `src/components/` ou `src/server/`. A ligação entre o componente de telefones e o formulário acontece em `app/`.
- **Migração:**
  - arquivo `db/migracoes/0065_tentativas.sql`, com a linha 1 `-- ver docs/db/0065.md` como único comentário, tudo dentro de `BEGIN; … COMMIT;`, como na `0063` e na `0064`;
  - antes de criar, confira com `git fetch origin && git ls-tree -r --name-only origin/main db/migracoes | tail -3` que 0065 continua livre; se não estiver, use o próximo número em tudo (arquivo, doc e textos deste plano).
- **A autoridade é do banco.** Validação dos campos novos, permissão de marcar, a regra do "tentar de novo", o contador e a máscara de leitura ficam no SQL.
- **Banco novo com código antigo** (a janela entre aplicar a migração e publicar):
  - a assinatura de 7 argumentos de `contato_registrar_direto` continua existindo e funcionando;
  - `telefones` continua sendo um array de texto;
  - nenhuma coluna nova é obrigatória.
- **Código novo lendo resumo antigo:** chave ausente vira o vazio da chave (`[]`, `{}`, `null`), como a fatia 1 fez com `telefones`.
- **Telefone:** só dígitos, 10 ou 11, sem o 55. É a mesma normalização de `empresa_telefones_lista` (0064).
- **Dias úteis:** segunda a sexta, sem feriados. `nao_atendeu` volta em 2 dias úteis e `mensagem_enviada` em 1. A data da tentativa é a de `criado_em` em `America/Sao_Paulo`.
- **Textos fixos da interface, exatamente assim:**

  | Onde | Texto |
  |---|---|
  | Resultado novo | `Mandei mensagem no WhatsApp` |
  | Motivos do risco | `Não existe`, `É de outra empresa` |
  | Botões do risco | `Marcar número`, `Desfazer`, `Cancelar` |
  | Campo do formulário | `Número usado`, com a opção `Não informar` |
  | Canal ao lado do número | `· ligação`, `· WhatsApp` |
  | Situação por número | `2× sem resposta · última 09/12`, `falou em 09/12` |
  | Histórico, marcação | `(11) 99999-0001 marcado como 'não existe'`, `(11) 99999-0001 marcado como 'é de outra empresa'` |
  | Histórico, desfazer | `(11) 99999-0001 voltou a valer` |
  | Histórico, contato com número | `<resultado> · (11) 98765-1201` |
  | Campo de hora | `Hora do próximo passo` |
  | Data com hora | `12/12 às 15:00` |
  | Rótulo no Meu dia | `Tentar de novo` |
  | Texto do passo no "tentar de novo" | `Não atendeu em 09/12`, `Mandei mensagem em 10/12` |
  | Avisos do formulário | `Sem data, volta no seu Meu dia em 12/12 para tentar de novo.`, `Seu retorno de 15/12 continua marcado.` |
  | Contador | `1 tentativa`, `N tentativas` |

- **Interface:** alvos de toque com pelo menos 44 px e o retorno de toque do design system (fatia `2026-12-02-retorno-de-toque`).
- **Inventário de testes:** depois de acrescentar teste unitário, rode `npm run test:inventario`.
  - Se o gerador falhar localmente (já aconteceu), edite `tests/inventario-unitario.txt` à mão.
  - `# Total` precisa ser igual ao número de linhas com ` :: `.
  - O inventário vai no mesmo commit.
- **Falha local conhecida:** `src/docs.test.ts` falha só por causa do `CONTINUIDADE-CODEX.md` não rastreado; não é regressão.
- **Rodada longa parada sem motivo:** antes de culpar o código, confira a suspensão do Windows (Kernel-Power 506/507).

## Pontos de atenção na revisão

1. **Rascunho ou envio pendente salvo antes desta fatia.** O `crm:contato:v1:<id>` foi gravado sem `telefone`, `canal` e `proximoPassoHora`. O esperado:
   - o rascunho é lido com os três vazios;
   - "Confirmar envio anterior" reenvia o mesmo comando, sem cair em "Resolva o envio anterior…".

   Teste na Tarefa 6.
2. **Código antigo contra o banco novo.** A chamada de 7 argumentos registra contato como antes, com os campos novos nulos. Teste na Tarefa 1.
3. **Número riscado enquanto o formulário está aberto com ele em "Número usado".** O esperado: o registro entra, e a versão do vínculo não muda por causa do risco. Testes nas Tarefas 1 e 2.
4. **Fuso no "tentar de novo".** Um "não atendeu" às 23:30 de sexta em São Paulo é 02:30 de sábado em UTC. O esperado: conta a partir de sexta e volta na terça. Teste na Tarefa 4.
5. **Limite da hora.** Para um retorno de hoje às 15:00:
   - às 15:00 ainda é `hoje`;
   - às 15:01 é `atrasado`.

   Um retorno de hoje sem hora continua `hoje` até 23:59. Teste na Tarefa 4.

---

### Task 1: contato com número, canal, hora e "mandei mensagem"

**Arquivos:**
- Criar: `db/migracoes/0065_tentativas.sql`, `docs/db/0065.md` (seção "Contato")
- Criar: `tests/integracao/tentativas-contato.test.ts`
- Modificar: `src/lib/atendimento.ts`, `src/features/contato/tipos.ts`, `src/features/contato/regras.ts`, `src/features/contato/acao.ts`, `src/features/contato/mensagens.ts` (só se aparecer falta nova), `src/server/atendimento/operacoes.ts`
- Testes: `src/features/contato/regras.test.ts`, `src/features/contato/tipos.test.ts`

**Interfaces:**
- Produz (SQL):
  - `contato.telefone text NULL CHECK (telefone ~ '^[0-9]{10,11}$')`;
  - `contato.canal text NULL CHECK (canal IN ('ligacao','whatsapp'))`;
  - `contato.proximo_passo_hora time NULL`, com `CHECK (proximo_passo_hora IS NULL OR proximo_passo_data IS NOT NULL)`.
- Produz (SQL): `atendimento_executar` recriado a partir do corpo da 0063, com:
  - o tipo `mensagem_enviada` na lista aceita;
  - leitura de `p_entrada->>'telefone'`, `->>'canal'` e `->>'proximoPassoHora'`;
  - recusa com `dados_invalidos` nestes casos:
    - telefone fora de `^[0-9]{10,11}$`;
    - canal fora de `ligacao`/`whatsapp`;
    - hora sem data;
    - hora fora de `^([01][0-9]|2[0-3]):[0-5][0-9]$`;
    - `mensagem_enviada` com canal `ligacao`;
  - `mensagem_enviada` com canal nulo grava `whatsapp`.
- Produz (SQL): nova sobrecarga `contato_registrar_direto(p_empresa uuid, p_chave uuid, p_versao integer, p_tipo text, p_nota text, p_passo text, p_data text, p_hora text, p_telefone text, p_canal text) RETURNS jsonb`.
  - Monta o jsonb com as chaves `proximoPassoHora`, `telefone` e `canal`, cada uma passada por `nullif(btrim(...),'')`.
  - Os mesmos `REVOKE`/`GRANT` da de 7 argumentos.
  - A de 7 argumentos fica como está.
- Produz (TS):
  - `TIPOS_CONTATO` com `'mensagem_enviada'` logo depois de `'nao_atendeu'`;
  - `EntradaContato` ganha `proximoPassoHora: string | null`, `telefone: string | null` e `canal: 'ligacao' | 'whatsapp' | null`;
  - `export type CanalContato = 'ligacao' | 'whatsapp'` em `src/lib/atendimento.ts`;
  - `ROTULO.mensagem_enviada = 'Mandei mensagem no WhatsApp'`, `DESFECHO_SUGERIDO.mensagem_enviada = 'devolver'`, `EXIGE_POSSE.mensagem_enviada = false`.
- Produz (TS): `validarContatoDireto(entrada: { tipo; nota; proximoPasso; proximoPassoData; proximoPassoHora?: string; telefone?: string; canal?: string }, fase)`. Aplica as mesmas regras do SQL: campo ausente ou vazio vira `null`, e `mensagem_enviada` com canal vazio sai com canal `'whatsapp'`.
- Produz (TS): `registrarContatoDireto` chama a sobrecarga de 10 argumentos: `'SELECT contato_registrar_direto($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS resultado'`. `registrarContatoAcao` lê do `FormData` os campos `proximoPassoHora`, `telefone` e `canal`.

- [ ] **Passo 1: escrever os testes de integração que falham** em `tests/integracao/tentativas-contato.test.ts`. Siga `tests/integracao/contato-registrar.test.ts` e o fixture `contatoDireto` (`tests/integracao/fixtures/contato-direto`).

```ts
test('grava número, canal e hora', async () => {
  // contato_registrar_direto de 10 args: tipo 'retornar_depois', passo 'Ligar', data '2026-12-15', hora '15:00', telefone '11987651201', canal 'ligacao'
  // SELECT telefone, canal, to_char(proximo_passo_hora,'HH24:MI') FROM contato WHERE id = (último)
  expect(linha).toEqual({ telefone: '11987651201', canal: 'ligacao', hora: '15:00' })
})
test('mensagem_enviada sem canal grava whatsapp', async () => { /* canal null → 'whatsapp' */ })
test.each([
  ['telefone com 9 dígitos', { telefone: '119876512' }],
  ['telefone com 55', { telefone: '5511987651201' }],
  ['canal desconhecido', { canal: 'sms' }],
  ['hora sem data', { hora: '15:00', data: null, passo: null }],
  ['hora 24:00', { hora: '24:00' }],
  ['mensagem_enviada por ligação', { tipo: 'mensagem_enviada', canal: 'ligacao' }],
])('recusa %s com dados_invalidos', async (_n, campos) => {
  expect(r).toEqual({ ok: false, motivo: 'dados_invalidos' })
})
test('a assinatura antiga de 7 argumentos continua registrando, com os campos novos nulos', async () => { /* ponto 2 */ })
test('telefone que não está na lista da empresa é aceito: o banco só confere o formato', async () => { /* ponto 3, parte do contato */ })
test('replay com a mesma chave e os mesmos campos novos devolve repetida', async () => {})
```

- [ ] **Passo 2: escrever os testes unitários que falham.**
  - Em `regras.test.ts`, cubra os mesmos casos de recusa com `falta: 'dados_invalidos'`. Inclua também:
    - `mensagem_enviada` com canal vazio → `valor.canal === 'whatsapp'`;
    - campos novos ausentes → `null` nos três.
  - Em `tipos.test.ts`: `TIPOS_CONTATO[2] === 'mensagem_enviada'` e `ROTULO.mensagem_enviada === 'Mandei mensagem no WhatsApp'`.
- [ ] **Passo 3: rodar e ver falhar.** Comandos: `npx vitest run --project integracao tests/integracao/tentativas-contato.test.ts` e `npx vitest run --project unitario src/features/contato`. Esperado: FAIL, porque a coluna, a função e o tipo ainda não existem.
- [ ] **Passo 4: implementar a migração (seção 1) e o TypeScript.** Procure as listas de tipos em SQL e TS que precisam do tipo novo com `grep -rn "'nao_atendeu'" db/migracoes src app`. Considere só a definição mais recente de cada função SQL. Nos `Record<TipoContato, …>` o `tsc` aponta o que faltar.
- [ ] **Passo 5: rodar e ver passar.** Rode os mesmos comandos do Passo 3, mais `npm run typecheck` e `npx vitest run --project integracao tests/integracao/contato-registrar.test.ts tests/integracao/atendimento-direto.test.ts`. Esperado: PASS.
- [ ] **Passo 6: documentar e fazer o commit.** Em `docs/db/0065.md`, seção "Contato": os campos novos, por que a sobrecarga de 7 argumentos fica (código antigo no ar) e a regra do canal do `mensagem_enviada`. Rode o inventário e faça o commit `feat(banco): contato guarda número, canal e hora; resultado mandei mensagem`.

---

### Task 2: marcação de número (riscado para todos)

**Arquivos:**
- Modificar: `db/migracoes/0065_tentativas.sql` (seção 2), `docs/db/0065.md` (seção "Marcação de número")
- Criar: `tests/integracao/telefone-marcacao.test.ts`
- Criar: `src/server/telefones/marcacao.ts`, `src/features/telefones/acao.ts`
- Teste: `src/features/telefones/acao.test.ts`

**Interfaces:**
- Produz (SQL): tabela `telefone_marcacao`:
  - colunas `id uuid PK DEFAULT gen_random_uuid()`, `empresa_id uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT` e `telefone text NOT NULL CHECK (telefone ~ '^[0-9]{10,11}$')`;
  - coluna `acao text NOT NULL CHECK (acao IN ('marcou','desfez'))`;
  - coluna `motivo text CHECK ((acao='marcou') = (motivo IN ('nao_existe','outra_empresa')))`;
  - colunas `criado_em timestamptz NOT NULL DEFAULT now()` e `criado_por uuid REFERENCES usuario(id)`;
  - o gatilho `definir_auditoria`, como em `contato`;
  - índice `(empresa_id, telefone, criado_em DESC, id DESC)`.
- A tabela tem RLS ligada:
  - a política de leitura é idêntica à `contato_leitura` (`pode_ler() AND EXISTS (SELECT 1 FROM empresa e WHERE e.id=telefone_marcacao.empresa_id)`);
  - não há política de escrita: `GRANT SELECT` para `app_usuario`, e só.
- Produz (SQL), ambas `SECURITY DEFINER SET search_path = ''`, com `GRANT EXECUTE` para `app_usuario`:
  - `telefone_marcar(p_empresa uuid, p_telefone text, p_motivo text) RETURNS jsonb`;
  - `telefone_desmarcar(p_empresa uuid, p_telefone text) RETURNS jsonb`.
- Regras das duas funções:
  - **Permissão:** `pode_escrever()` E (`eh_gestor()` OU o usuário é vendedor ativo e é o `vendedor_id` do `empresa_vinculo` da empresa). Fora disso devolvem `{ok:false,motivo:'sem_permissao'}`.
  - **Número:** precisa estar em `empresa_telefones_lista(p_empresa, v.vendedor_id)`. Fora disso, ou com motivo fora de `nao_existe`/`outra_empresa`, devolvem `{ok:false,motivo:'dados_invalidos'}`.
  - **Concorrência:** `SELECT … FROM empresa WHERE id=p_empresa FOR UPDATE` serializa marcações da mesma empresa.
  - **Estado atual** é o último evento do par empresa e telefone.
    - Marcar com o mesmo motivo do estado atual não grava nada: `{ok:true,alterada:false}`.
    - Marcar com motivo diferente grava um evento novo.
    - Desmarcar número que não está marcado: `{ok:true,alterada:false}`.
    - Fora esses casos, `{ok:true,alterada:true}`.
  - **Não tocam em `empresa_vinculo`:** a versão não muda.
- Produz (TS, `src/server/telefones/marcacao.ts`):
  - `type MotivoRisco = 'nao_existe' | 'outra_empresa'` (exportado de `src/lib/telefone.ts`, junto com `MOTIVO_RISCO: Record<MotivoRisco,string> = { nao_existe: 'Não existe', outra_empresa: 'É de outra empresa' }`);
  - `type ResultadoMarcacao = { ok: true; alterada: boolean } | { ok: false; motivo: 'sem_permissao' | 'dados_invalidos' }`;
  - `marcarTelefone(usuarioId: string, empresaId: string, telefone: string, motivo: MotivoRisco): Promise<ResultadoMarcacao>`;
  - `desmarcarTelefone(usuarioId: string, empresaId: string, telefone: string): Promise<ResultadoMarcacao>`;
  - as duas validam o UUID e o formato do telefone antes do SQL e traduzem `42501` em `sem_permissao`, como `operacoes.ts`.
- Produz (TS, `src/features/telefones/acao.ts`, `'use server'`):
  - `marcarTelefoneAcao(empresaId: string, telefone: string, motivo: MotivoRisco): Promise<ResultadoMarcacao>`;
  - `desmarcarTelefoneAcao(empresaId: string, telefone: string): Promise<ResultadoMarcacao>`;
  - as duas usam `exigir('usuario')` e chamam `revalidatePath` nos mesmos caminhos de `registrarContatoAcao`.

- [ ] **Passo 1: escrever os testes de integração que falham** em `tests/integracao/telefone-marcacao.test.ts`. Use `cenarioAtendimento` e `vincularEmpresaTeste`, com uma empresa de telefone `1133334444` e cadastral `11977776666`.

```ts
test('dono marca, o evento fica gravado e a versão do vínculo não muda', async () => {
  expect(await marcar(c.vendedorId, id, '11977776666', 'nao_existe')).toEqual({ ok: true, alterada: true })
  expect(versaoDepois).toBe(versaoAntes)
})
test('marcar de novo com o mesmo motivo não grava', async () => { /* alterada:false, count de eventos igual */ })
test('trocar o motivo grava outro evento; desmarcar grava desfez; desmarcar de novo é alterada:false', async () => {})
test('gestor marca e desfaz', async () => {})
test('outro vendedor recebe sem_permissao', async () => {})
test('usuário com senha provisória recebe sem_permissao', async () => { /* pode_escrever() falso */ })
test('número fora da lista da empresa e motivo desconhecido recebem dados_invalidos', async () => {})
test('quem não lê a empresa não lê as marcações dela', async () => { /* SELECT * FROM telefone_marcacao como c.outroId → [] */ })
test('contato registrado com o número já riscado entra normalmente', async () => { /* ponto 3 */ })
test('app_usuario não insere direto na tabela', async () => { /* INSERT como usuário comum → erro 42501 */ })
```

- [ ] **Passo 2: escrever os testes unitários que falham** em `src/features/telefones/acao.test.ts`. Use um mock de `exigir`, de `marcarTelefone` e de `revalidatePath`, como em `src/features/contato/acao.test.ts`:
  - a ação repassa o resultado do repositório;
  - com `ok:true`, a ação revalida os caminhos;
  - telefone com máscara (`'(11) 97777-6666'`) chega ao repositório como `'11977776666'`.
- [ ] **Passo 3: rodar e ver falhar.** Comando: `npx vitest run --project integracao tests/integracao/telefone-marcacao.test.ts` e `npx vitest run --project unitario src/features/telefones`. Esperado: FAIL.
- [ ] **Passo 4: implementar a seção 2 da migração, o repositório e a ação.**
- [ ] **Passo 5: rodar e ver passar** com os mesmos comandos e `npm run typecheck`.
- [ ] **Passo 6: documentar e fazer o commit.** Em `0065.md`, seção "Marcação de número": por que é registro de eventos e não coluna, quem marca, por que não muda a versão e o motivo de o gestor também poder marcar. Commit: `feat(banco): marcação de número riscado, com eventos e permissão no banco`.

---

### Task 3: resumos com riscados, situação por número, contador e retorno combinado

**Arquivos:**
- Modificar: `db/migracoes/0065_tentativas.sql` (seção 3: `CREATE OR REPLACE` de `empresa_resumos_base` e de `prospeccao_pessoal`, a partir dos corpos da 0064), `docs/db/0065.md` (seção "Resumos")
- Criar: `tests/integracao/tentativas-resumos.test.ts`
- Modificar: `src/lib/empresa-visual.ts`, `src/lib/telefone.ts`, `src/features/funil/consulta.ts` (`semTelefones` e `TelefonesNegociacao`)
- Testes: `src/lib/empresa-visual.test.ts` (crie se não existir), `tests/integracao/telefones-resumos.test.ts` (só ajuste, se algum caso antigo depender de número que agora pode ser riscado)

**Interfaces:**
- Produz (SQL): `empresa_resumos_base` passa a devolver, em `dados`, as chaves abaixo.

  | Chave | Conteúdo | Sem permissão |
  |---|---|---|
  | `telefones` | a lista da 0064 **sem** os números cujo último evento é `marcou`, na mesma ordem | `[]` |
  | `telefonesRiscados` | `[{ numero, motivo, por, em }]` para os números da lista cujo último evento é `marcou`, na ordem da lista | `[]` |
  | `telefonesTentativas` | `{ [numero]: { semResposta, ultimaEm, falouEm } }`, só para números da lista com pelo menos um contato com aquele `telefone` | `{}` |
  | `tentativas` | `count(*)` dos contatos da empresa com `tipo <> 'nao_liguei'`, de qualquer autor | `null` |
  | `retornoCombinado` | `{ data: 'YYYY-MM-DD', hora: 'HH:MM' \| null }` do contato apontado por `agenda_contato_id` quando o vínculo não está arquivado | `null` |
  | `whatsappConfirmado` | o da 0064, ou `null` se o número estiver riscado | `null` |

  Detalhes das chaves:
  - **`telefonesRiscados`:** `por` é o nome em `usuario_publico` (pode ser null); `em` é o `criado_em` do evento.
  - **`telefonesTentativas`:** "conversa" são os tipos `retornar_depois`, `sem_interesse`, `interessado` e `acompanhamento`. As datas são `criado_em` em `America/Sao_Paulo`.
    - `semResposta` é o número de `nao_atendeu` e `mensagem_enviada` naquele número depois da última conversa nele.
    - `ultimaEm` é a data da mais recente dessas; é `null` quando `semResposta` é 0.
    - `falouEm` é a data da conversa quando a tentativa mais recente no número é uma conversa; senão, `null`.
  - **`retornoCombinado`** é `null` se não houver agenda.
  - **Máscara:** todas as chaves novas usam a mesma condição da 0064, `eh_gestor() OR v.vendedor_id = usuario_atual()`. Para os outros vêm `[]`, `[]`, `{}`, `null` e `null`.
- Produz (SQL): `prospeccao_pessoal` repassa `tentativas` no CTE `resumo` (`(s.dados->>'tentativas')::integer AS tentativas`).
- Produz (TS, `src/lib/telefone.ts`): `type TelefoneRiscado = { numero: string; motivo: MotivoRisco; por: string | null; em: string }` e `type TentativasNumero = { semResposta: number; ultimaEm: string | null; falouEm: string | null }`.
- Produz (TS): `ResumoEmpresa` ganha os campos opcionais `telefonesRiscados?: TelefoneRiscado[]`, `telefonesTentativas?: Record<string, TentativasNumero>`, `tentativas?: number | null` e `retornoCombinado?: { data: string; hora: string | null } | null`. `resumoEmpresa()` copia os quatro quando presentes, como já faz com `telefones`.
- Produz (TS): `semTelefones` do Funil também apaga `telefonesRiscados` e `telefonesTentativas`. `TelefonesNegociacao` ganha esses dois campos, lidos do resumo, com `[]` e `{}` quando ausentes.

- [ ] **Passo 1: escrever os testes de integração que falham** em `tests/integracao/tentativas-resumos.test.ts`. Use `empresas_resumos_ler` para o dono e `gestor_empresas_resumos_ler` para o gestor. Os contatos de cenário são inseridos direto em `contato`, com `criado_em` controlado, como faz `tests/integracao/agenda-atendimento.test.ts`.

```ts
test('número riscado sai de telefones e entra em telefonesRiscados com motivo, autor e data', async () => {
  expect(e.telefones).toEqual(['1133334444'])
  expect(e.telefonesRiscados).toEqual([{ numero: '11977776666', motivo: 'nao_existe', por: nomeDoVendedor /* o nome do vendedor do cenário, lido de usuario */, em: expect.any(String) }])
})
test('desfazer devolve o número à lista, na posição original', async () => {})
test('selo do WhatsApp some quando o número confirmado é riscado', async () => {})
test('situação por número: sem resposta desde a última conversa', async () => {
  // no número 11987651201: interessado (01/12), nao_atendeu (05/12), mensagem_enviada (09/12)
  expect(e.telefonesTentativas['11987651201']).toEqual({ semResposta: 2, ultimaEm: '2026-12-09', falouEm: null })
})
test('situação por número: a mais recente foi conversa', async () => {
  // nao_atendeu (05/12), interessado (09/12)
  expect(e.telefonesTentativas['11987651201']).toEqual({ semResposta: 0, ultimaEm: null, falouEm: '2026-12-09' })
})
test('contador ignora nao_liguei e marcações e conta contato de qualquer autor, inclusive autor nulo', async () => {
  expect(e.tentativas).toBe(3)
})
test('retornoCombinado traz data e hora do contato da agenda; vínculo arquivado devolve null', async () => {})
test('vendedor que não é dono recebe as chaves novas vazias (consulta direta à base, como em telefones-resumos.test.ts)', async () => {
  expect(dados).toMatchObject({ telefonesRiscados: [], telefonesTentativas: {}, tentativas: null, retornoCombinado: null })
})
test('prospeccao_pessoal traz tentativas no card', async () => {})
```

- [ ] **Passo 2: escrever o teste unitário que falha.** `resumoEmpresa` copia as quatro chaves novas quando presentes e não cria nenhuma quando ausentes. Em `src/features/funil/consulta.test.ts` (ou onde `semTelefones` já é testado), cubra que `telefonesRiscados` e `telefonesTentativas` saem do quadro.
- [ ] **Passo 3: rodar e ver falhar.** Comando: `npx vitest run --project integracao tests/integracao/tentativas-resumos.test.ts`. Esperado: FAIL.
- [ ] **Passo 4: implementar a seção 3 e os tipos.** A situação por número e o contador são subconsultas na própria `empresa_resumos_base`, usando o índice `contato_empresa_idx`. Se ficar ilegível, extraia auxiliares `LANGUAGE sql STABLE SET search_path = ''` com `REVOKE … FROM PUBLIC`, no padrão de `empresa_telefones_lista`.
- [ ] **Passo 5: rodar e ver passar.** Rode os mesmos testes e também `tests/integracao/telefones-resumos.test.ts`, `tests/integracao/empresas-resumos.test.ts` e `npm run typecheck`.
- [ ] **Passo 6: documentar e fazer o commit.** Em `0065.md`, seção "Resumos": as chaves, a máscara e a definição de "conversa". Atualize a seção dos resumos em `docs/db/fundacao.md`. Commit: `feat(banco): resumos com números riscados, tentativas por número e contador`.

---

### Task 4: "tentar de novo" e hora no Meu dia

**Arquivos:**
- Modificar: `db/migracoes/0065_tentativas.sql` (seção 4), `docs/db/0065.md` (seção "Tentar de novo")
- Criar: `src/lib/tentativas.ts`, `src/lib/tentativas.test.ts`, `tests/integracao/tentar-de-novo.test.ts`
- Modificar: `src/server/atendimento/consulta.ts`, `src/lib/agenda-atendimento.ts`, `src/lib/agenda-periodos.ts`, `app/meu-dia/page.tsx`, `app/meu-dia/agenda.ts`
- Teste: `app/meu-dia/agenda.test.ts` (o existente)

**Interfaces:**
- Produz (SQL), `LANGUAGE sql IMMUTABLE SET search_path = ''`: `dia_util_somar(p_data date, p_dias integer) RETURNS date`. Soma `p_dias` dias de segunda a sexta. A partir de sábado ou domingo, o primeiro dia útil conta como 1.
- Produz (SQL), `LANGUAGE sql STABLE SET search_path = ''` (invocador, porque as RLS de `contato` e `empresa_vinculo` já valem): `atendimento_tentar_de_novo(p_empresa uuid) RETURNS TABLE(data date, tipo text, em timestamptz)`.
  - Devolve uma linha quando o vínculo não está arquivado, `agenda_contato_id` é nulo, `NOT empresa_cliente(p_empresa)` e o contato mais recente da empresa com `tipo <> 'nao_liguei'` (por `criado_em DESC, id DESC`) é `nao_atendeu` ou `mensagem_enviada`.
  - `data` é `dia_util_somar((em AT TIME ZONE 'America/Sao_Paulo')::date, 2 ou 1)`.
  - Nos outros casos, nenhuma linha.
  - `GRANT EXECUTE` para `app_usuario`.
- Produz (TS, `src/lib/tentativas.ts`):
  - `DIAS_TENTAR_DE_NOVO = { nao_atendeu: 2, mensagem_enviada: 1 } as const`;
  - `somarDiasUteis(data: string, dias: number): string`, com datas `YYYY-MM-DD`;
  - `dataTentarDeNovo(dataTentativa: string, tipo: keyof typeof DIAS_TENTAR_DE_NOVO): string`;
  - `textoTentativas(n: number): string`, que devolve `'1 tentativa'` ou `` `${n} tentativas` ``;
  - `dataHoraCurta(data: string, hora: string | null): string`, que devolve `'12/12 às 15:00'` ou `'12/12'`.
- Produz (TS, `src/lib/agenda-periodos.ts`): `horaCivilSaoPaulo(agora: Date): string`, no formato `'HH:MM'`.
- Produz (TS): `EmpresaComigo` ganha:
  - `proximoPassoHora: string | null`;
  - `origemRetorno: 'combinado' | 'tentar_de_novo' | null`;
  - `ultimaTentativa: { tipo: 'nao_atendeu' | 'mensagem_enviada'; em: string } | null`.
- Produz (TS): `lerEmpresasAtendimento(usuarioId, somenteClientes, somenteComAgenda, hoje?, agora?)` e `lerAgendaAtendimento(usuarioId, hoje?, agora?)`. O SQL ganha o parâmetro `$5::time`; quando ele vem nulo, vale `(now() AT TIME ZONE 'America/Sao_Paulo')::time`.
  - **Com `somenteComAgenda` verdadeiro (Meu dia):**
    - entram também os vínculos com linha em `atendimento_tentar_de_novo`;
    - nessas linhas, `proximoPassoData` é a data calculada, `proximoPasso` é nulo, `proximoPassoHora` é nulo, `origemRetorno` é `'tentar_de_novo'` e `situacaoRetorno` e `vencido` saem dessa data;
    - nas linhas da agenda, `origemRetorno` é `'combinado'`.
  - **Com `somenteComAgenda` falso (Carteira e Prospecção):**
    - `origemRetorno` é `'combinado'` quando há agenda e `null` sem agenda;
    - `ultimaTentativa` é nulo;
    - as linhas sem agenda continuam `sem_data`. Nada muda além de `proximoPassoHora`.
  - **Regra de atrasado com hora**, nos dois caminhos: `data < hoje`, ou `data = hoje AND hora IS NOT NULL AND hora < agora`.
- Produz (TS): `agendaDoDia` ordena por peso, depois data, depois hora (as com hora antes das sem hora, e por hora), depois nome.

- [ ] **Passo 1: escrever os testes unitários que falham** em `src/lib/tentativas.test.ts`. Datas de referência: 10/12/2026 é quinta.

```ts
test.each([
  ['2026-12-10', 2, '2026-12-14'], // quinta + 2 → segunda
  ['2026-12-11', 2, '2026-12-15'], // sexta + 2 → terça
  ['2026-12-12', 2, '2026-12-15'], // sábado + 2 → terça
  ['2026-12-13', 1, '2026-12-14'], // domingo + 1 → segunda
  ['2026-12-09', 1, '2026-12-10'], // quarta + 1 → quinta
  ['2026-12-31', 1, '2027-01-01'], // virada de ano (feriado conta como útil)
])('somarDiasUteis(%s, %i) = %s', (d, n, esperado) => expect(somarDiasUteis(d, n)).toBe(esperado))
test('textoTentativas', () => { expect(textoTentativas(1)).toBe('1 tentativa'); expect(textoTentativas(3)).toBe('3 tentativas') })
test('dataHoraCurta', () => { expect(dataHoraCurta('2026-12-12', '15:00')).toBe('12/12 às 15:00'); expect(dataHoraCurta('2026-12-12', null)).toBe('12/12') })
```

  Em `app/meu-dia/agenda.test.ts`, cubra a ordem dentro do mesmo dia: 09:00, 15:00, e depois as sem hora por nome.
- [ ] **Passo 2: escrever os testes de integração que falham** em `tests/integracao/tentar-de-novo.test.ts`, chamando `lerAgendaAtendimento(vendedor, hoje, agora)`.

```ts
test('não atendeu sem data, sem agenda: aparece como tentar de novo em 2 dias úteis', async () => {
  // contato nao_atendeu criado_em '2026-12-11T15:00:00-03:00' (sexta)
  expect(linha).toMatchObject({ origemRetorno: 'tentar_de_novo', proximoPassoData: '2026-12-15', ultimaTentativa: { tipo: 'nao_atendeu' } })
})
test('mandei mensagem volta em 1 dia útil', async () => {})
test('23:30 de sexta em São Paulo conta como sexta', async () => { /* criado_em '2026-12-12T02:30:00Z' → '2026-12-15'; ponto 4 */ })
test('retorno combinado vale mais: nao_atendeu depois dele não cria tentar de novo e a agenda continua', async () => {})
test('cliente não recebe tentar de novo', async () => {})
test('empresa em negociação recebe tentar de novo', async () => {})
test('nao_liguei depois do nao_atendeu não esconde o tentar de novo', async () => {})
test('interessado depois do nao_atendeu cancela o tentar de novo', async () => {})
test('contato antigo com criado_por nulo também conta', async () => {})
test('vínculo arquivado não aparece', async () => {})
test('hora: às 15:00 o retorno de hoje às 15:00 é hoje; às 15:01 é atrasado; sem hora continua hoje às 23:59', async () => { /* ponto 5 */ })
test('Carteira (somenteComAgenda=false) não muda: empresa só com nao_atendeu continua sem_data', async () => {})
test('o espelho em TypeScript bate com o banco', async () => {
  // para cada dia de 2026-12-07 a 2026-12-20 e cada tipo, SELECT dia_util_somar(d, n) === somarDiasUteis(d, n)
})
```

- [ ] **Passo 3: rodar e ver falhar.** Comando: `npx vitest run --project unitario src/lib/tentativas.test.ts app/meu-dia` e `npx vitest run --project integracao tests/integracao/tentar-de-novo.test.ts`. Esperado: FAIL.
- [ ] **Passo 4: implementar.** Faça a seção 4 da migração, `src/lib/tentativas.ts`, o SQL de `lerEmpresasAtendimento` (um `LEFT JOIN LATERAL atendimento_tentar_de_novo(e.id)` só usado quando `$3` é verdadeiro), os tipos, `horaCivilSaoPaulo`, `page.tsx` (passa `horaCivilSaoPaulo(new Date())`) e a ordem em `agendaDoDia`.
- [ ] **Passo 5: rodar e ver passar.** Rode os mesmos testes e também `tests/integracao/agenda-atendimento.test.ts`, `tests/integracao/meu-dia-historico.test.ts`, `tests/integracao/leituras-atendimento-final.test.ts` e `npm run typecheck`.
- [ ] **Passo 6: documentar e fazer o commit.** Em `0065.md`, seção "Tentar de novo":
  - a regra;
  - por que é calculado na leitura;
  - o espelho em TS e o teste que os mantém iguais;
  - o efeito do primeiro dia (as empresas esquecidas aparecem todas, a maioria atrasada).

  Commit: `feat: não atendeu volta sozinho ao Meu dia e retorno ganha hora`.

---

### Task 5: histórico com número usado, hora e marcações

**Arquivos:**
- Modificar: `src/features/contato/historico.ts`, `src/features/contato/linha-do-tempo.tsx`, `src/lib/historico-comercial.ts`, `src/components/crm/historico-comercial.tsx` (se a natureza nova precisar de aparência própria)
- Modificar os chamadores que passam o histórico à `LinhaDoTempo`: `app/fila/formulario.tsx`, `app/fila/atendimento/conteudo.ts`, `app/carteira/[id]/ficha.tsx`, `app/carteira/[id]/ficha-legada.tsx`, `app/empresas/[id]/ficha.tsx`, `app/empresas/[id]/ficha-leitura.ts`, `app/meu-dia/historico.ts`, `app/meu-dia/retorno-painel.tsx`
- Testes: `src/features/contato/linha-do-tempo.test.tsx`, `tests/integracao/contato-historico.test.ts`

**Interfaces:**
- Consome: a tabela `telefone_marcacao` (Tarefa 2) e as colunas novas de `contato` (Tarefa 1).
- Produz: `Contato` ganha `telefone: string | null`, `canal: CanalContato | null` e `proximoPassoHora: string | null`.
- Produz: `type MarcacaoTelefone = { id: string; telefone: string; acao: 'marcou' | 'desfez'; motivo: MotivoRisco | null; criadoEm: Date; autor: string | null }`.
- Produz: `ResultadoHistorico = { ok: true; contatos: Contato[]; marcacoes: MarcacaoTelefone[] } | Falha`. As marcações vêm de uma segunda consulta, com o mesmo `usuario_publico` para o autor. `contatos` não muda de conteúdo. Por isso `contatos[0]` continua sendo o último contato, e a `UltimaNota` não muda.
- Produz: `EventoHistoricoComercial.natureza` ganha `'marcacao_telefone'`. `filtrarEventosHistorico` trata a natureza nova como atendimento (aparece em `todos` e em `atendimentos`).
- Produz: `LinhaDoTempo({ contatos, marcacoes = [], ... })` junta os dois em ordem `criadoEm DESC`.
  - Título de uma marcação: `` `${telefoneEmpresa(t)} marcado como '${MOTIVO_RISCO[motivo].toLocaleLowerCase('pt-BR')}'` ``. Título de um desfazer: `` `${telefoneEmpresa(t)} voltou a valer` ``. O autor aparece como nos outros eventos.
  - O resultado de um contato com telefone ganha `` ` · ${telefoneEmpresa(telefone)}` ``.
  - O próximo passo mostra `dataHoraCurta(data, hora)`.
- Produz: `eventosDeContatos(contatos, marcacoes = [])` aceita as marcações, porque é exportada e usada no Meu dia.

- [ ] **Passo 1: escrever os testes que falham.**
  - Em `linha-do-tempo.test.tsx`:
    - marcação aparece com `(11) 99999-0001 marcado como 'não existe'` e o autor;
    - desfazer aparece como `(11) 99999-0001 voltou a valer`;
    - contato com número aparece como `Liguei, não falei com ninguém · (11) 98765-1201`;
    - próximo passo com hora aparece como `12/12 às 15:00`;
    - a ordem junta contatos e marcações por data.
  - Em `contato-historico.test.ts`:
    - `lerHistorico` traz `marcacoes` com autor;
    - quem não lê a empresa recebe as duas listas vazias;
    - `contatos` não inclui marcações.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `npx vitest run --project unitario src/features/contato/linha-do-tempo.test.tsx` e `npx vitest run --project integracao tests/integracao/contato-historico.test.ts`. Esperado: FAIL.
- [ ] **Passo 3: implementar e passar `marcacoes` em todos os chamadores.** Para achá-los, rode `grep -rn "LinhaDoTempo\|eventosDeContatos\|lerHistorico" app src`.
- [ ] **Passo 4: rodar e ver passar.** Rode os mesmos testes e também `tests/integracao/meu-dia-historico.test.ts`, `npm run typecheck` e `npm run lint`.
- [ ] **Passo 5: fazer o commit.** Rode o inventário e faça o commit `feat: histórico mostra número usado, hora e números riscados`.

---

### Task 6: componente de telefones com riscado, situação por número e "usar"

**Arquivos:**
- Modificar: `src/components/crm/telefones-empresa.tsx`, `src/components/crm/telefones-empresa.module.css`, `app/design/galeria.tsx`
- Teste: `src/components/crm/telefones-empresa.dom.test.tsx` (o da fatia 1; se tiver outro nome, use o existente)

**Interfaces:**
- Consome: `TelefoneRiscado`, `TentativasNumero`, `MotivoRisco` e `MOTIVO_RISCO` (Tarefas 2 e 3).
- Produz: as props novas de `TelefonesEmpresa`, todas opcionais:
  - `riscados?: TelefoneRiscado[]`;
  - `tentativasPorNumero?: Record<string, TentativasNumero>`;
  - `aoUsar?: (telefone: string, canal: CanalContato) => void`;
  - `marcacao?: { marcar: (telefone: string, motivo: MotivoRisco) => Promise<boolean>; desmarcar: (telefone: string) => Promise<boolean> }`.
- Comportamento:
  - **`aoUsar`** é chamado no clique de `Ligar` (canal `'ligacao'`) e de `WhatsApp` (canal `'whatsapp'`), com os dígitos. O clique não chama `preventDefault`: o link continua abrindo.
  - **Variante `completa`:**
    - Abaixo de cada número não riscado aparece a situação dele: `` `${semResposta}× sem resposta · última ${dd/mm}` `` quando `semResposta > 0`, `` `falou em ${dd/mm}` `` quando `falouEm`, e nada nos outros casos.
    - Os riscados vêm depois, com o número riscado (`<s>`), sem `Ligar`, `WhatsApp` e `Copiar`, e com o texto `` `${MOTIVO_RISCO[motivo]} · ${por ?? 'sistema'} · ${dd/mm}` ``.
    - Com `marcacao`, cada número não riscado ganha `Marcar número`. O botão abre, na própria linha, `Não existe`, `É de outra empresa` e `Cancelar`. Cada riscado ganha `Desfazer`.
    - Enquanto a promessa não volta, os botões daquela linha ficam ocupados.
    - Se a resposta for `false`, aparece no `role="status"` o texto `Não foi possível marcar o número. Tente novamente.`
  - **Variante `compacta`:** ignora `riscados`, `tentativasPorNumero` e `marcacao`. O resumo já tira os riscados de `telefones` (Tarefa 3).
  - **Lista vazia com riscados:** se `telefones` estiver vazio e houver riscados na completa, aparece `Sem telefone cadastrado` e, abaixo, os riscados.

- [ ] **Passo 1: escrever os testes de DOM que falham.**
  - Clicar em `Ligar` chama `aoUsar('11987651201','ligacao')`, e `WhatsApp` chama com `'whatsapp'`.
  - A situação por número aparece com os dois textos.
  - Os riscados aparecem por último, sem `Ligar`, com o motivo e com `Desfazer`.
  - `Marcar número` → `Não existe` chama `marcar('11977776666','nao_existe')`.
  - Uma resposta `false` mostra o aviso.
  - A compacta não mostra riscados nem `Marcar número`.
  - Sem `marcacao`, nenhum botão de marcar aparece.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `npx vitest run --project unitario src/components/crm/telefones-empresa`. Esperado: FAIL.
- [ ] **Passo 3: implementar o componente e acrescentar à galeria** o estado "Completa com riscados e situação por número".
- [ ] **Passo 4: rodar e ver passar.** Rode os mesmos testes, `npm run lint` e o E2E da galeria (`tests/e2e/design-system.spec.ts`), se ele comparar a galeria.
- [ ] **Passo 5: fazer o commit.** Rode o inventário e faça o commit `feat: telefones mostram riscados, situação por número e marcação`.

---

### Task 7: formulário com "Número usado", hora e avisos, ligado ao painel

**Arquivos:**
- Modificar: `src/features/contato/rascunho.ts`, `src/features/contato/formulario.tsx`
- Modificar: `app/fila/formulario.tsx` (estado do número escolhido, `aoUsar`, `marcacao`, `riscados`, `tentativasPorNumero`), `app/funil/modal.tsx` (passa `telefones`, riscados, situação e `marcacao`), `app/carteira/[id]/ficha.tsx` (passa `telefones` quando a ficha já tiver a lista no resumo; se não tiver, o campo não aparece ali)
- Testes: `src/features/contato/rascunho.test.ts`, `src/features/contato/formulario.dom.test.tsx`, `src/features/contato/formulario.test.tsx`

**Interfaces:**
- Consome: `dataTentarDeNovo` e `dataHoraCurta` (Tarefa 4); `dataCivilSaoPaulo` (`src/lib/agenda-periodos.ts`); `marcarTelefoneAcao` e `desmarcarTelefoneAcao` (Tarefa 2), chamados de `app/`; `retornoCombinado` do resumo (Tarefa 3).
- Produz: `RascunhoContato` ganha `proximoPassoHora: string`, `telefone: string` e `canal: '' | CanalContato`. Em `rascunhoInicial`, os três são `''`.
- Produz: `decodificarSessaoContato` aceita valor sem as três chaves e as preenche com `''`. Chave presente com tipo errado é `erro`.
- Produz: `prepararEnvio(anterior, versao, valor)`.
  - Normaliza os três campos: `proximoPassoHora` vira `''` quando não há data, e `mensagem_enviada` recebe canal `'whatsapp'`.
  - Antes de comparar com `anterior.valor`, normaliza também o anterior pela mesma função. Assim um envio salvo antes desta fatia volta igual (ponto 1).
- Produz: as props novas de `FormularioContato`, todas opcionais:
  - `telefones?: string[]`: os números oferecidos em `Número usado`. O campo só aparece com pelo menos 1;
  - `numeroEscolhido?: { telefone: string; canal: CanalContato; marca: number } | null`: quando `marca` muda e o formulário não está congelado, aplica `alterar({ telefone, canal })`;
  - `retornoCombinado?: { data: string; hora: string | null } | null`. Quando o formulário se prepara sozinho (`prepararContatoAcao`), usa o `retornoCombinado` da empresa lida.
- Comportamento do formulário:
  - **A lista de resultados** segue `TIPOS_CONTATO`, então `Mandei mensagem no WhatsApp` aparece logo depois de `Liguei, não falei com ninguém`. Escolher esse resultado põe canal `'whatsapp'` no rascunho.
  - **`Número usado`** é um `NativeSelect` com `Não informar` e os números formatados. Quando há canal, o texto `· ligação` ou `· WhatsApp` aparece ao lado. Trocar o número à mão no select limpa o canal, a não ser que o resultado seja `mensagem_enviada`.
  - **`Hora do próximo passo`** é um `<Input type="time">` ao lado da data. Fica desabilitado sem data, e apagar a data apaga a hora.
  - **Avisos:** com tipo `nao_atendeu` ou `mensagem_enviada`, sem data e com fase diferente de `cliente`:
    - com `retornoCombinado`, mostra `Seu retorno de ${dataHoraCurta(data, hora)} continua marcado.`;
    - sem `retornoCombinado`, mostra `Sem data, volta no seu Meu dia em ${dd/mm de dataTentarDeNovo(hojeSP, tipo)} para tentar de novo.`
- Ligação em `app/fila/formulario.tsx`:
  - guarda `numeroEscolhido` em estado;
  - passa `aoUsar={(t, c) => setNumeroEscolhido({ telefone: t, canal: c, marca: Date.now() })}` ao `TelefonesEmpresa`;
  - passa `telefones`, `numeroEscolhido` e `retornoCombinado` ao `FormularioContato`;
  - monta `marcacao` com as duas ações. Cada uma devolve `r.ok`, e em seguida o painel chama `router.refresh()`.
  - A marcação só é passada quando `empresa.situacao` não é `indisponivel` nem `arquivada`.

- [ ] **Passo 1: escrever os testes que falham.**
  - Em `rascunho.test.ts`:
    - um rascunho antigo, sem os três campos, é decodificado com `''`;
    - `prepararEnvio` com um `anterior` antigo e o mesmo valor devolve o próprio `anterior` (ponto 1);
    - hora sem data é normalizada para `''`;
    - `mensagem_enviada` recebe canal `whatsapp`.
  - Em `formulario.dom.test.tsx`:
    - `numeroEscolhido` preenche `Número usado` e mostra `· ligação`;
    - a hora fica desabilitada sem data e é apagada com a data;
    - os dois avisos aparecem nos casos certos e somem com data preenchida ou em fase `cliente`;
    - o `FormData` enviado leva `telefone`, `canal` e `proximoPassoHora`.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `npx vitest run --project unitario src/features/contato`. Esperado: FAIL.
- [ ] **Passo 3: implementar o rascunho, o formulário e as ligações em `app/`.**
- [ ] **Passo 4: rodar e ver passar.** Rode os mesmos testes, `npx vitest run --project unitario app/fila app/funil app/carteira`, `npm run typecheck` e `npm run lint`.
- [ ] **Passo 5: fazer o commit.** Rode o inventário e faça o commit `feat: formulário registra número usado, hora e avisa o retorno automático`.

---

### Task 8: contador no card e no painel, e "tentar de novo" e hora nas telas

**Arquivos:**
- Modificar: `src/components/crm/card-empresa.tsx` (contador), `app/fila/atendimento/painel.tsx` (contador ao lado do nome)
- Modificar: `app/meu-dia/painel.tsx` (rótulo, hora e texto do passo), `app/meu-dia/retorno-painel.tsx` (hora no passo)
- Modificar: a exibição da data do retorno na Carteira (`app/carteira/lista.tsx`, `app/carteira/[id]/ficha.tsx`) e no Funil (`src/features/funil/consulta.ts`, que lê `proximo_passo_hora` junto de `retorno`, e o componente do quadro que mostra `retorno`). Para achar os pontos de exibição, rode `grep -rn "proximoPassoData\|retorno" app/carteira app/funil`.
- Testes: os testes de DOM existentes desses componentes (`card-empresa`, `painel` do Meu dia, quadro do Funil), mais `tests/integracao/funil-agenda-upgrade.test.ts` para a hora do Funil

**Interfaces:**
- Consome: `tentativas` do resumo (Tarefa 3); `origemRetorno`, `ultimaTentativa` e `proximoPassoHora` (Tarefa 4); `textoTentativas` e `dataHoraCurta` (Tarefa 4).
- Comportamento:
  - **Card:** mostra `textoTentativas(e.tentativas)` quando `e.tentativas >= 1`, com a mesma condição de exibição dos telefones (`mostraTelefones`). Sem contador, não reserva espaço.
  - **Painel de atendimento:** mostra o contador ao lado do nome quando `>= 1`.
  - **Meu dia:**
    - linhas com `origemRetorno === 'tentar_de_novo'` ganham o rótulo `Tentar de novo`, ao lado do estado (`Atrasado`, `Hoje` etc.);
    - no lugar do passo aparece `Não atendeu em dd/mm` ou `Mandei mensagem em dd/mm`, a partir de `ultimaTentativa`;
    - a data aparece com `dataHoraCurta(proximoPassoData, proximoPassoHora)`.
  - **Carteira e Funil:** onde a data do próximo passo aparece, usam `dataHoraCurta`.

- [ ] **Passo 1: escrever os testes que falham.**
  - O card mostra `3 tentativas` e não mostra nada com 0 ou ausente.
  - O painel mostra `1 tentativa`.
  - O Meu dia mostra `Tentar de novo` e `Não atendeu em 09/12` numa linha de tentar de novo, e `12/12 às 15:00` numa linha com hora.
  - O Funil mostra a hora no retorno.
- [ ] **Passo 2: rodar e ver falhar.** Comando: `npx vitest run --project unitario src/components/crm app/meu-dia app/fila app/funil app/carteira`. Esperado: FAIL.
- [ ] **Passo 3: implementar.**
- [ ] **Passo 4: rodar e ver passar.** Rode os mesmos testes, `npm run typecheck`, `npm run lint` e `npx vitest run --project integracao tests/integracao/funil-agenda-upgrade.test.ts`.
- [ ] **Passo 5: fazer o commit.** Rode o inventário e faça o commit `feat: contador de tentativas, tentar de novo e hora nas telas`.

---

### Task 9: ponta a ponta, documentos e fechamento

**Arquivos:**
- Criar: `tests/e2e/tentativas.spec.ts`, `tests/e2e/dados-tentativas.ts`
- Modificar: `scripts/e2e/run.mts` (`prepararTentativas`, no padrão de `prepararLigacaoRapida`)
- Modificar: `docs/db/0065.md` (revisão final), `docs/db/fundacao.md`, `docs/db/divida-tecnica.md`, `docs/operacao/ligar-pelo-notebook.md`

**Interfaces:**
- Consome: tudo das Tarefas 1 a 8.

- [ ] **Passo 1: escrever o E2E** `tests/e2e/tentativas.spec.ts`, com um vendedor e uma empresa com dois números, um deles do Google.
  - Antes dos cliques, instale no documento um ouvinte de captura que chama `preventDefault` em `a[href^="tel:"]` e `a[href^="https://wa.me/"]`. O `onClick` do React continua rodando, e o navegador não sai da página.
  - **Cenário 1:**
    1. Abrir o atendimento e clicar em `WhatsApp` no segundo número.
    2. Escolher `Mandei mensagem no WhatsApp` e registrar.
    3. Conferir no histórico `Mandei mensagem no WhatsApp · (11) …`, e `1 tentativa` ao lado do nome.
    4. No Meu dia, a empresa aparece com `Tentar de novo` e `Mandei mensagem em dd/mm`.
  - **Cenário 2:**
    1. Marcar o primeiro número como `Não existe`.
    2. Ele vai para o fim, riscado, sem `Ligar`.
    3. O histórico mostra `… marcado como 'não existe'`.
    4. `Desfazer` devolve o número.
  - **Cenário 3:** uma empresa semeada com `nao_atendeu` de 20/11/2026, sem agenda, aparece no Meu dia como atrasada, com `Tentar de novo`.
  - **Cenário 4:** registrar `Falei, pediu para ligar em outro momento`, com próximo passo `Ligar de novo`, data e hora `15:00`. O Meu dia mostra `dd/mm às 15:00`.
- [ ] **Passo 2: rodar.** Comando: `npm run test:e2e -- tests/e2e/tentativas.spec.ts`. Esperado: PASS. Se falhar, corrija a causa na tarefa dona do código, não no teste.
- [ ] **Passo 3: rodar a suíte inteira.** Comandos: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integracao` e `npm run test:e2e`. O único vermelho aceito é o `src/docs.test.ts` local conhecido.
- [ ] **Passo 4: fechar os documentos.**
  - **`docs/db/0065.md`** completo, com a ordem de publicação: aplicar a 0065 antes do código. O código antigo continua funcionando com o banco novo; o código novo grava pela assinatura de 10 argumentos e por isso exige a 0065.
  - **`docs/db/fundacao.md`** com as chaves novas dos resumos e a tabela `telefone_marcacao`.
  - **`docs/db/divida-tecnica.md`:**
    - fatia 2 marcada como feita;
    - dívidas novas, cada uma com seu gatilho:
      - o "tentar de novo" fora dos painéis do gestor;
      - feriados;
      - nenhuma tela do gestor com a lista completa de telefones, por isso ele não tem onde marcar, embora o banco permita;
      - o custo de calcular a situação por número nos resumos de listas grandes;
    - tabela de verificação manual desta fatia, com tudo "a fazer": ligar pelo notebook e pelo celular, riscar e desfazer, o Meu dia no primeiro dia e o aviso do formulário.
  - **`docs/operacao/ligar-pelo-notebook.md`** com o número usado, o riscado e o "tentar de novo".
- [ ] **Passo 5: fazer o commit.** Commit: `test(e2e): tentativas que não se perdem; docs: fecha a fatia 2`.
