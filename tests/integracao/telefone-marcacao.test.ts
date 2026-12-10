import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { criarBancoDeTeste, type BancoDeTeste } from './ajuda'
import { cenarioAtendimento, vincularEmpresaTeste } from './atendimento-fixtures'
import { desmarcarTelefone, marcarTelefone } from '@/src/server/telefones/marcacao'

// Fatia 2: número riscado para todos. Eventos em telefone_marcacao, escrita só por função.
let banco: BancoDeTeste
let c: Awaited<ReturnType<typeof cenarioAtendimento>>
let id: string
beforeAll(async () => { banco = await criarBancoDeTeste(); c = await cenarioAtendimento(banco) })
afterAll(async () => { await banco?.derrubar() })
beforeEach(async () => {
  await banco.sql('UPDATE usuario SET ativo=true,senha_provisoria_pendente=false')
  const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Marcação','1133334444') RETURNING id")
  id = e.id
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"11977776666\"]')", [id])
  await vincularEmpresaTeste(banco, id, c.vendedorId, 'legado')
})

type R = { ok: boolean; alterada?: boolean; motivo?: string }
const marcar = (quem: string, empresa: string, tel: string, motivo: string) =>
  banco.comoUsuario(quem, async e => (await e<{ r: R }>('SELECT telefone_marcar($1,$2,$3) AS r', [empresa, tel, motivo])).linhas[0].r)
const desmarcar = (quem: string, empresa: string, tel: string) =>
  banco.comoUsuario(quem, async e => (await e<{ r: R }>('SELECT telefone_desmarcar($1,$2) AS r', [empresa, tel])).linhas[0].r)
const eventos = () => banco.sql<{ acao: string; motivo: string | null; criado_por: string }>(
  'SELECT acao,motivo,criado_por FROM telefone_marcacao WHERE empresa_id=$1 ORDER BY criado_em,id', [id])
const versao = async () => (await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [id]))[0].versao

test('dono marca, o evento fica gravado e a versão do vínculo não muda', async () => {
  const antes = await versao()
  expect(await marcar(c.vendedorId, id, '11977776666', 'nao_existe')).toEqual({ ok: true, alterada: true })
  expect(await eventos()).toEqual([{ acao: 'marcou', motivo: 'nao_existe', criado_por: c.vendedorId }])
  expect(await versao()).toBe(antes)
})

test('marcar de novo com o mesmo motivo não grava', async () => {
  await marcar(c.vendedorId, id, '11977776666', 'nao_existe')
  expect(await marcar(c.vendedorId, id, '11977776666', 'nao_existe')).toEqual({ ok: true, alterada: false })
  expect(await eventos()).toHaveLength(1)
})

test('trocar o motivo grava outro evento; desmarcar grava desfez; desmarcar de novo é alterada:false', async () => {
  await marcar(c.vendedorId, id, '11977776666', 'nao_existe')
  expect(await marcar(c.vendedorId, id, '11977776666', 'outra_empresa')).toEqual({ ok: true, alterada: true })
  expect(await desmarcar(c.vendedorId, id, '11977776666')).toEqual({ ok: true, alterada: true })
  expect(await desmarcar(c.vendedorId, id, '11977776666')).toEqual({ ok: true, alterada: false })
  expect((await eventos()).map(e => [e.acao, e.motivo])).toEqual([['marcou', 'nao_existe'], ['marcou', 'outra_empresa'], ['desfez', null]])
})

test('desmarcar número nunca marcado é alterada:false', async () => {
  expect(await desmarcar(c.vendedorId, id, '1133334444')).toEqual({ ok: true, alterada: false })
  expect(await eventos()).toEqual([])
})

test('gestor marca e desfaz', async () => {
  expect(await marcar(c.gestorId, id, '1133334444', 'outra_empresa')).toEqual({ ok: true, alterada: true })
  expect(await desmarcar(c.gestorId, id, '1133334444')).toEqual({ ok: true, alterada: true })
  expect((await eventos()).map(e => e.criado_por)).toEqual([c.gestorId, c.gestorId])
})

test('outro vendedor recebe sem_permissao', async () => {
  expect(await marcar(c.outroId, id, '11977776666', 'nao_existe')).toEqual({ ok: false, motivo: 'sem_permissao' })
  expect(await desmarcar(c.outroId, id, '11977776666')).toEqual({ ok: false, motivo: 'sem_permissao' })
  expect(await eventos()).toEqual([])
})

test('vendedor desativado recebe sem_permissao', async () => {
  await banco.sql('UPDATE usuario SET ativo=false WHERE id=$1', [c.vendedorId])
  expect(await marcar(c.vendedorId, id, '11977776666', 'nao_existe')).toEqual({ ok: false, motivo: 'sem_permissao' })
})

test('usuário com senha provisória recebe sem_permissao', async () => {
  await banco.sql('UPDATE usuario SET senha_provisoria_pendente=true WHERE id=$1', [c.vendedorId])
  expect(await marcar(c.vendedorId, id, '11977776666', 'nao_existe')).toEqual({ ok: false, motivo: 'sem_permissao' })
  expect(await eventos()).toEqual([])
})

test('número fora da lista da empresa e motivo desconhecido recebem dados_invalidos', async () => {
  expect(await marcar(c.vendedorId, id, '11900001111', 'nao_existe')).toEqual({ ok: false, motivo: 'dados_invalidos' })
  expect(await marcar(c.vendedorId, id, '11977776666', 'engano')).toEqual({ ok: false, motivo: 'dados_invalidos' })
  expect(await marcar(c.vendedorId, id, '(11) 97777-6666', 'nao_existe')).toEqual({ ok: false, motivo: 'dados_invalidos' })
  expect(await eventos()).toEqual([])
})

test('empresa sem vínculo: vendedor recebe sem_permissao', async () => {
  const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Sem dono','1144445555') RETURNING id")
  expect(await marcar(c.vendedorId, e.id, '1144445555', 'nao_existe')).toEqual({ ok: false, motivo: 'sem_permissao' })
})

test('quem não lê a empresa não lê as marcações dela', async () => {
  await marcar(c.vendedorId, id, '11977776666', 'nao_existe')
  const visto = (quem: string) => banco.comoUsuario(quem, async e => (await e<{ n: number }>('SELECT count(*)::int AS n FROM telefone_marcacao WHERE empresa_id=$1', [id])).linhas[0].n)
  expect(await visto(c.vendedorId)).toBe(1)
  expect(await visto(c.gestorId)).toBe(1)
  expect(await visto(c.outroId)).toBe(0)
})

test('contato registrado com o número já riscado entra normalmente', async () => {
  const v = await versao()
  await marcar(c.vendedorId, id, '11977776666', 'nao_existe')
  const r = await banco.comoUsuario(c.vendedorId, async e => (await e<{ r: R }>("SELECT contato_registrar_direto($1,$2,$3,'nao_atendeu',NULL,NULL,NULL,NULL,'11977776666','ligacao') AS r", [id, randomUUID(), v])).linhas[0].r)
  expect(r).toMatchObject({ ok: true })
})

test('app_usuario não insere direto na tabela', async () => {
  await expect(banco.comoUsuario(c.vendedorId, e => e("INSERT INTO telefone_marcacao(empresa_id,telefone,acao,motivo) VALUES($1,'11977776666','marcou','nao_existe')", [id])))
    .rejects.toMatchObject({ code: '42501' })
})

test('o servidor normaliza a máscara e traduz o resultado', async () => {
  expect(await marcarTelefone(c.vendedorId, id, '(11) 97777-6666', 'nao_existe')).toEqual({ ok: true, alterada: true })
  expect(await desmarcarTelefone(c.vendedorId, id, '(11) 97777-6666')).toEqual({ ok: true, alterada: true })
  expect(await marcarTelefone(c.outroId, id, '11977776666', 'nao_existe')).toEqual({ ok: false, motivo: 'sem_permissao' })
  expect(await marcarTelefone(c.vendedorId, 'nao-e-uuid', '11977776666', 'nao_existe')).toEqual({ ok: false, motivo: 'dados_invalidos' })
  expect(await marcarTelefone(c.vendedorId, id, '123', 'nao_existe')).toEqual({ ok: false, motivo: 'dados_invalidos' })
})
