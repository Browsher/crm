import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { criarBancoDeTeste, criarUsuario, type BancoDeTeste } from './ajuda'
import { vincularGrupoAtivo } from './grupos-fixtures'
let banco: BancoDeTeste, eu: string
beforeAll(async () => { banco = await criarBancoDeTeste(); eu = await criarUsuario(banco, 'vendedor', 'Eu') })
afterAll(async () => { await banco?.derrubar() })

// Caracterização: o modo ligação não chama atendimento_iniciar; registrar o contato direto já inicia.
test('registrar contato em empresa A contatar sem iniciar grava, preenche iniciada_em e tira de disponivel', async () => {
  const [{ id: empresa }] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Empresa a contatar','11987654321') RETURNING id")
  await vincularGrupoAtivo(banco, [empresa])
  await banco.sql("INSERT INTO empresa_vinculo(empresa_id,vendedor_id,origem_inicial) VALUES($1,$2,'legado')", [empresa, eu])
  const antes = await banco.sql<{ iniciada_em: Date | null; versao: number }>('SELECT iniciada_em,versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  expect(antes[0].iniciada_em).toBeNull()

  const disponiveis = () => banco.comoUsuario(eu, async e => (await e<{ d: { empresas: { id: string }[] } }>(`SELECT prospeccao_pessoal('{"disponibilidade":"disponivel"}') AS d`)).linhas[0].d.empresas.map(x => x.id))
  expect(await disponiveis()).toContain(empresa)

  const r = await banco.comoUsuario(eu, async e => (await e<{ r: { ok: boolean } }>("SELECT contato_registrar_direto($1,$2,$3,'nao_atendeu',NULL,NULL,NULL) AS r", [empresa, randomUUID(), antes[0].versao])).linhas[0].r)
  expect(r).toMatchObject({ ok: true })
  expect((await banco.sql<{ iniciada_em: Date | null }>('SELECT iniciada_em FROM empresa_vinculo WHERE empresa_id=$1', [empresa]))[0].iniciada_em).not.toBeNull()
  expect(await disponiveis()).not.toContain(empresa)
})
