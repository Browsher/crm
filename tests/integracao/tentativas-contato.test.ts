import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { criarBancoDeTeste, criarUsuario, type BancoDeTeste } from './ajuda'
import { vincularGrupoAtivo } from './grupos-fixtures'
import { registrarContatoDireto } from '@/src/server/atendimento/operacoes'

// Fatia 2: o contato guarda número, canal e hora, e aceita "mandei mensagem".
let banco: BancoDeTeste, eu: string, empresa: string
beforeAll(async () => { banco = await criarBancoDeTeste(); eu = await criarUsuario(banco, 'vendedor', 'Eu') })
afterAll(async () => { await banco?.derrubar() })
beforeEach(async () => {
  ;[{ id: empresa }] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Empresa própria','11987654321') RETURNING id")
  await vincularGrupoAtivo(banco, [empresa])
  await banco.sql("INSERT INTO empresa_vinculo(empresa_id,vendedor_id,origem_inicial) VALUES($1,$2,'legado')", [empresa, eu])
})

type Campos = { tipo?: string; passo?: string | null; data?: string | null; hora?: string | null; telefone?: string | null; canal?: string | null }
type Resposta = { ok: boolean; motivo?: string; versao?: number; repetida?: boolean }
async function registrar(c: Campos = {}, chave = randomUUID()): Promise<Resposta> {
  const [v] = await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  const valores = { tipo: 'retornar_depois', passo: 'Ligar', data: '2026-12-15', hora: '15:00', telefone: '11987651201', canal: 'ligacao', ...c }
  return banco.comoUsuario(eu, async e => (await e<{ r: Resposta }>('SELECT contato_registrar_direto($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS r',
    [empresa, chave, v.versao, valores.tipo, null, valores.passo, valores.data, valores.hora, valores.telefone, valores.canal])).linhas[0].r)
}
async function ultimo() {
  const [l] = await banco.sql<{ tipo: string; telefone: string | null; canal: string | null; hora: string | null }>(
    "SELECT tipo,telefone,canal,to_char(proximo_passo_hora,'HH24:MI') AS hora FROM contato WHERE empresa_id=$1 ORDER BY criado_em DESC,id DESC LIMIT 1", [empresa])
  return l
}

test('grava número, canal e hora', async () => {
  expect(await registrar()).toMatchObject({ ok: true })
  expect(await ultimo()).toEqual({ tipo: 'retornar_depois', telefone: '11987651201', canal: 'ligacao', hora: '15:00' })
})

test('mensagem_enviada sem canal grava whatsapp', async () => {
  expect(await registrar({ tipo: 'mensagem_enviada', passo: null, data: null, hora: null, canal: null })).toMatchObject({ ok: true })
  expect(await ultimo()).toEqual({ tipo: 'mensagem_enviada', telefone: '11987651201', canal: 'whatsapp', hora: null })
})

test.each<[string, Campos]>([
  ['telefone com 9 dígitos', { telefone: '119876512' }],
  ['telefone com 55', { telefone: '5511987651201' }],
  ['canal desconhecido', { canal: 'sms' }],
  ['hora sem data', { tipo: 'nao_atendeu', hora: '15:00', data: null, passo: null }],
  ['hora 24:00', { hora: '24:00' }],
  ['hora sem dois dígitos', { hora: '9:00' }],
  ['mensagem_enviada por ligação', { tipo: 'mensagem_enviada', canal: 'ligacao' }],
])('recusa %s com dados_invalidos', async (_nome, campos) => {
  expect(await registrar(campos)).toEqual({ ok: false, motivo: 'dados_invalidos' })
  expect(await banco.sql('SELECT id FROM contato WHERE empresa_id=$1', [empresa])).toEqual([])
})

test('a assinatura antiga de 7 argumentos continua registrando, com os campos novos nulos', async () => {
  const [v] = await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  const r = await banco.comoUsuario(eu, async e => (await e<{ r: Resposta }>("SELECT contato_registrar_direto($1,$2,$3,'nao_atendeu',NULL,NULL,NULL) AS r", [empresa, randomUUID(), v.versao])).linhas[0].r)
  expect(r).toMatchObject({ ok: true })
  expect(await ultimo()).toEqual({ tipo: 'nao_atendeu', telefone: null, canal: null, hora: null })
})

test('telefone que não está na lista da empresa é aceito: o banco só confere o formato', async () => {
  expect(await registrar({ telefone: '1144445555' })).toMatchObject({ ok: true })
  expect((await ultimo()).telefone).toBe('1144445555')
})

test('replay com a mesma chave e os mesmos campos novos devolve repetida', async () => {
  const chave = randomUUID()
  const [{ versao }] = await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  expect(await registrar({}, chave)).toMatchObject({ ok: true, repetida: false })
  // O replay reenvia o mesmo comando, com a versão que ele leu antes.
  const replay = await banco.comoUsuario(eu, async e => (await e<{ r: Resposta }>('SELECT contato_registrar_direto($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS r',
    [empresa, chave, versao, 'retornar_depois', null, 'Ligar', '2026-12-15', '15:00', '11987651201', 'ligacao'])).linhas[0].r)
  expect(replay).toMatchObject({ ok: true, repetida: true })
  expect(await banco.sql('SELECT id FROM contato WHERE empresa_id=$1', [empresa])).toHaveLength(1)
})

test('o servidor envia número, canal e hora pela assinatura nova', async () => {
  const [v] = await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  const r = await registrarContatoDireto(eu, { empresaId: empresa, chave: randomUUID(), versao: v.versao },
    { tipo: 'mensagem_enviada', nota: null, proximoPasso: 'Conferir resposta', proximoPassoData: '2026-12-11', proximoPassoHora: '09:30', telefone: '11987651201', canal: 'whatsapp' })
  expect(r).toMatchObject({ ok: true })
  expect(await ultimo()).toEqual({ tipo: 'mensagem_enviada', telefone: '11987651201', canal: 'whatsapp', hora: '09:30' })
})

test('envio gravado pela assinatura antiga e confirmado pela nova é repetição, não chave reutilizada', async () => {
  // Código antigo grava e perde a resposta; depois da publicação, "Confirmar envio anterior" reenvia pela de 10.
  const chave = randomUUID()
  const [v] = await banco.sql<{ versao: number }>('SELECT versao FROM empresa_vinculo WHERE empresa_id=$1', [empresa])
  const antiga = await banco.comoUsuario(eu, async e => (await e<{ r: Resposta }>("SELECT contato_registrar_direto($1,$2,$3,'nao_atendeu','Caixa postal',NULL,NULL) AS r", [empresa, chave, v.versao])).linhas[0].r)
  expect(antiga).toMatchObject({ ok: true })
  const nova = await banco.comoUsuario(eu, async e => (await e<{ r: Resposta }>("SELECT contato_registrar_direto($1,$2,$3,'nao_atendeu','Caixa postal',NULL,NULL,NULL,NULL,NULL) AS r", [empresa, chave, v.versao])).linhas[0].r)
  expect(nova).toMatchObject({ ok: true, repetida: true })
  expect(await banco.sql('SELECT id FROM contato WHERE empresa_id=$1', [empresa])).toHaveLength(1)
})
