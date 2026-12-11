import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { criarBancoDeTeste, criarUsuario, type BancoDeTeste } from './ajuda'
import { vincularEmpresaTeste } from './atendimento-fixtures'
import { lerAgendaAtendimento, lerEmpresasAtendimento } from '@/src/server/atendimento/consulta'
import { somarDiasUteis } from '@/src/lib/tentativas'

// Fatia 2: "não atendeu" e "mandei mensagem" voltam sozinhos ao Meu dia do dono.
const HOJE = '2026-12-16' // quarta
let banco: BancoDeTeste, eu: string, outro: string, empresa: string
beforeAll(async () => { banco = await criarBancoDeTeste(); eu = await criarUsuario(banco, 'vendedor', 'Eu'); outro = await criarUsuario(banco, 'vendedor', 'Outro') })
afterAll(async () => { await banco?.derrubar() })
beforeEach(async () => {
  await banco.sql('UPDATE empresa_vinculo SET arquivada_em=now(),agenda_contato_id=NULL')
  ;[{ id: empresa }] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Tentar de novo','1133334444') RETURNING id")
  await vincularEmpresaTeste(banco, empresa, eu, 'legado')
})

async function contato(tipo: string, em: string, autor: string | null = eu, agenda?: { passo: string; data: string; hora?: string }) {
  await banco.sql('ALTER TABLE contato DISABLE TRIGGER contato_auditoria')
  try {
    const [r] = await banco.sql<{ id: string }>(`INSERT INTO contato(empresa_id,tipo,criado_em,criado_por,proximo_passo,proximo_passo_data,proximo_passo_hora)
      VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id`, [empresa, tipo, em, autor, agenda?.passo ?? null, agenda?.data ?? null, agenda?.hora ?? null])
    if (agenda) await banco.sql('UPDATE empresa_vinculo SET agenda_contato_id=$2 WHERE empresa_id=$1', [empresa, r.id])
    return r.id
  } finally { await banco.sql('ALTER TABLE contato ENABLE TRIGGER contato_auditoria') }
}
async function linha(hoje = HOJE, agora = '10:00') {
  const r = await lerAgendaAtendimento(eu, hoje, agora)
  if (!r.ok) throw new Error('sem permissão')
  return r.linhas.find(l => l.id === empresa)
}

test('não atendeu sem data, sem agenda: aparece como tentar de novo em 2 dias úteis', async () => {
  await contato('nao_atendeu', '2026-12-11T15:00:00-03:00') // sexta
  expect(await linha()).toMatchObject({
    origemRetorno: 'tentar_de_novo', proximoPassoData: '2026-12-15', proximoPasso: null, proximoPassoHora: null,
    situacaoRetorno: 'atrasado', vencido: true, ultimaTentativa: { tipo: 'nao_atendeu', em: expect.any(String) },
  })
})

test('mandei mensagem volta em 1 dia útil', async () => {
  await contato('mensagem_enviada', '2026-12-15T09:00:00-03:00') // terça
  expect(await linha()).toMatchObject({ origemRetorno: 'tentar_de_novo', proximoPassoData: '2026-12-16', situacaoRetorno: 'hoje', ultimaTentativa: { tipo: 'mensagem_enviada' } })
})

test('a data no futuro fica como futuro', async () => {
  await contato('nao_atendeu', '2026-12-16T09:00:00-03:00')
  expect(await linha()).toMatchObject({ proximoPassoData: '2026-12-18', situacaoRetorno: 'futuro', vencido: false })
})

test('23:30 de sexta em São Paulo conta como sexta', async () => {
  await contato('nao_atendeu', '2026-12-12T02:30:00Z')
  expect((await linha())?.proximoPassoData).toBe('2026-12-15')
})

test('retorno combinado vale mais: nao_atendeu depois dele não cria tentar de novo e a agenda continua', async () => {
  await contato('retornar_depois', '2026-12-10T10:00:00-03:00', eu, { passo: 'Ligar de novo', data: '2026-12-20' })
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  expect(await linha()).toMatchObject({ origemRetorno: 'combinado', proximoPasso: 'Ligar de novo', proximoPassoData: '2026-12-20', ultimaTentativa: null })
})

test('cliente não recebe tentar de novo', async () => {
  await banco.sql('INSERT INTO empresa_fila(empresa_id,vendedor_id) VALUES($1,$2)', [empresa, eu])
  await banco.sql("INSERT INTO venda(empresa_id,autor_id,data,valor_centavos,chave,observacao) VALUES($1,$2,'2026-12-01',12345,$3,'Venda')", [empresa, eu, randomUUID()])
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  expect(await linha()).toBeUndefined()
})

test('empresa em negociação recebe tentar de novo', async () => {
  await banco.sql('INSERT INTO negociacao(empresa_id,vendedor_id) VALUES($1,$2)', [empresa, eu])
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  expect(await linha()).toMatchObject({ origemRetorno: 'tentar_de_novo' })
})

test('nao_liguei depois do nao_atendeu não esconde o tentar de novo', async () => {
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  await contato('nao_liguei', '2026-12-14T10:00:00-03:00')
  expect(await linha()).toMatchObject({ origemRetorno: 'tentar_de_novo', proximoPassoData: '2026-12-15' })
})

test('interessado depois do nao_atendeu cancela o tentar de novo', async () => {
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  await contato('interessado', '2026-12-14T10:00:00-03:00')
  expect(await linha()).toBeUndefined()
})

test('contato de outro autor e contato antigo com criado_por nulo também contam', async () => {
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00', null)
  expect(await linha()).toMatchObject({ origemRetorno: 'tentar_de_novo' })
  await contato('mensagem_enviada', '2026-12-14T10:00:00-03:00', outro)
  expect(await linha()).toMatchObject({ proximoPassoData: '2026-12-15', ultimaTentativa: { tipo: 'mensagem_enviada' } })
})

test('vínculo arquivado não aparece', async () => {
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  await banco.sql('UPDATE empresa_vinculo SET arquivada_em=now() WHERE empresa_id=$1', [empresa])
  expect(await linha()).toBeUndefined()
})

test('hora: às 15:00 o retorno de hoje às 15:00 é hoje; às 15:01 é atrasado; sem hora continua hoje às 23:59', async () => {
  await contato('retornar_depois', '2026-12-10T10:00:00-03:00', eu, { passo: 'Ligar', data: HOJE, hora: '15:00' })
  expect(await linha(HOJE, '15:00')).toMatchObject({ situacaoRetorno: 'hoje', vencido: false, proximoPassoHora: '15:00' })
  expect(await linha(HOJE, '15:01')).toMatchObject({ situacaoRetorno: 'atrasado', vencido: true })
  await banco.sql('UPDATE contato SET proximo_passo_hora=NULL WHERE empresa_id=$1', [empresa])
  expect(await linha(HOJE, '23:59')).toMatchObject({ situacaoRetorno: 'hoje', vencido: false, proximoPassoHora: null })
})

test('Carteira (somenteComAgenda=false) não muda: empresa só com nao_atendeu continua sem_data', async () => {
  await contato('nao_atendeu', '2026-12-11T10:00:00-03:00')
  const r = await lerEmpresasAtendimento(eu, false, false, HOJE, '10:00')
  if (!r.ok) throw new Error('sem permissão')
  expect(r.linhas.find(l => l.id === empresa)).toMatchObject({ situacaoRetorno: 'sem_data', proximoPassoData: null, origemRetorno: null, ultimaTentativa: null })
})

test('o espelho em TypeScript bate com o banco', async () => {
  const dias: string[] = []
  for (let d = new Date('2026-12-07T12:00:00Z'); d <= new Date('2026-12-20T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) dias.push(d.toISOString().slice(0, 10))
  const banco_ = await banco.sql<{ d: string; n: number; r: string }>(
    "SELECT d::text AS d,n,to_char(dia_util_somar(d::date,n),'YYYY-MM-DD') AS r FROM unnest($1::text[]) d CROSS JOIN (VALUES (1),(2)) x(n)", [dias])
  for (const { d, n, r } of banco_) expect(r, `${d} + ${n}`).toBe(somarDiasUteis(d, n))
})
