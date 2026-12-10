import { afterAll, beforeAll, expect, test } from 'vitest'
import { criarBancoDeTeste, type BancoDeTeste } from './ajuda'
import { cenarioAtendimento, vincularEmpresaTeste } from './atendimento-fixtures'

// Fatia 2: o resumo traz os números riscados, a situação de cada número, o contador e o retorno combinado.
type Resumo = Record<string, unknown> & { id: string; telefones: string[] }
let banco: BancoDeTeste
let c: Awaited<ReturnType<typeof cenarioAtendimento>>
let nomeVendedor: string
let plano: string
let indice = 0
beforeAll(async () => {
  banco = await criarBancoDeTeste()
  c = await cenarioAtendimento(banco)
  ;[{ nome: nomeVendedor }] = await banco.sql<{ nome: string }>('SELECT nome FROM usuario WHERE id=$1', [c.vendedorId])
  ;[{ id: plano }] = await banco.sql<{ id: string }>("INSERT INTO google_planejamento(vendedor_id,dia,nicho,bairro,cidade,uf) VALUES($1,'2026-10-19','Armarinhos','Sé','São Paulo','SP') RETURNING id", [c.vendedorId])
})
afterAll(async () => { await banco?.derrubar() })

async function empresa(dono = c.vendedorId) {
  const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Resumo','1133334444') RETURNING id")
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"11977776666\",\"11987651201\"]')", [e.id])
  await vincularEmpresaTeste(banco, e.id, dono, 'legado')
  return e.id
}
const ler = async (id: string, quem = c.vendedorId) => (await banco.comoUsuario(quem, async e =>
  (await e<{ r: { empresas: Resumo[] } }>('SELECT empresas_resumos_ler($1::uuid[]) AS r', [[id]])).linhas[0].r)).empresas[0]
const lerGestor = async (id: string) => (await banco.comoUsuario(c.gestorId, async e =>
  (await e<{ r: { empresas: Resumo[] } }>('SELECT gestor_empresas_resumos_ler($1::uuid[]) AS r', [[id]])).linhas[0].r)).empresas[0]
const marcar = (id: string, tel: string, motivo = 'nao_existe') => banco.comoUsuario(c.vendedorId, e => e('SELECT telefone_marcar($1,$2,$3)', [id, tel, motivo]))
const desmarcar = (id: string, tel: string) => banco.comoUsuario(c.vendedorId, e => e('SELECT telefone_desmarcar($1,$2)', [id, tel]))
async function contato(id: string, tipo: string, em: string, telefone: string | null = null, autor: string | null = c.vendedorId) {
  // O gatilho de auditoria troca criado_em por now(); desligado só para datar o cenário.
  await banco.sql('ALTER TABLE contato DISABLE TRIGGER contato_auditoria')
  try {
    const [r] = await banco.sql<{ id: string }>('INSERT INTO contato(empresa_id,tipo,telefone,criado_em,criado_por) VALUES($1,$2,$3,$4,$5) RETURNING id', [id, tipo, telefone, em, autor])
    return r.id
  } finally { await banco.sql('ALTER TABLE contato ENABLE TRIGGER contato_auditoria') }
}

test('número riscado sai de telefones e entra em telefonesRiscados com motivo, autor e data', async () => {
  const id = await empresa()
  await marcar(id, '11977776666')
  const e = await ler(id)
  expect(e.telefones).toEqual(['1133334444', '11987651201'])
  expect(e.telefonesRiscados).toEqual([{ numero: '11977776666', motivo: 'nao_existe', por: nomeVendedor, em: expect.any(String) }])
  expect((await lerGestor(id)).telefonesRiscados).toHaveLength(1)
})

test('desfazer devolve o número à lista, na posição original', async () => {
  const id = await empresa()
  await marcar(id, '11977776666')
  await desmarcar(id, '11977776666')
  const e = await ler(id)
  expect(e.telefones).toEqual(['1133334444', '11977776666', '11987651201'])
  expect(e.telefonesRiscados).toEqual([])
})

test('selo do WhatsApp some quando o número confirmado é riscado', async () => {
  const id = await empresa()
  await banco.sql(`INSERT INTO google_resultado(planejamento_id,indice,empresa_id,dados,situacao,entregue_em,canais_verificados)
    VALUES($1,$2,$3,'{"telefone":"11955554444"}','entregue',now(),'{whatsapp}')`, [plano, ++indice, id])
  expect((await ler(id)).whatsappConfirmado).toBe('11955554444')
  await marcar(id, '11955554444', 'outra_empresa')
  expect((await ler(id)).whatsappConfirmado).toBeNull()
})

test('situação por número: sem resposta desde a última conversa', async () => {
  const id = await empresa()
  await contato(id, 'interessado', '2026-12-01T15:00:00-03:00', '11987651201')
  await contato(id, 'nao_atendeu', '2026-12-05T15:00:00-03:00', '11987651201')
  await contato(id, 'mensagem_enviada', '2026-12-09T23:30:00-03:00', '11987651201')
  await contato(id, 'nao_atendeu', '2026-12-08T10:00:00-03:00', '1133334444')
  const e = await ler(id)
  expect(e.telefonesTentativas).toEqual({
    '11987651201': { semResposta: 2, ultimaEm: '2026-12-09', falouEm: null },
    '1133334444': { semResposta: 1, ultimaEm: '2026-12-08', falouEm: null },
  })
})

test('situação por número: a mais recente foi conversa', async () => {
  const id = await empresa()
  await contato(id, 'nao_atendeu', '2026-12-05T15:00:00-03:00', '11987651201')
  await contato(id, 'interessado', '2026-12-09T15:00:00-03:00', '11987651201')
  expect((await ler(id)).telefonesTentativas).toEqual({ '11987651201': { semResposta: 0, ultimaEm: null, falouEm: '2026-12-09' } })
})

test('situação por número ignora não liguei e números fora da lista', async () => {
  const id = await empresa()
  await contato(id, 'nao_liguei', '2026-12-05T15:00:00-03:00', '11987651201')
  await contato(id, 'nao_atendeu', '2026-12-05T15:00:00-03:00', '11900001111')
  expect((await ler(id)).telefonesTentativas).toEqual({})
})

test('contador ignora nao_liguei e marcações e conta contato de qualquer autor, inclusive autor nulo', async () => {
  const id = await empresa()
  await contato(id, 'nao_atendeu', '2026-12-01T10:00:00-03:00')
  await contato(id, 'mensagem_enviada', '2026-12-02T10:00:00-03:00', null, c.outroId)
  await contato(id, 'interessado', '2026-12-03T10:00:00-03:00', null, null)
  await contato(id, 'nao_liguei', '2026-12-04T10:00:00-03:00')
  await marcar(id, '11977776666')
  expect((await ler(id)).tentativas).toBe(3)
})

test('empresa sem contato tem contador zero', async () => {
  expect((await ler(await empresa())).tentativas).toBe(0)
})

test('retornoCombinado traz data e hora do contato da agenda; vínculo arquivado devolve null', async () => {
  const id = await empresa()
  expect((await ler(id)).retornoCombinado).toBeNull()
  const [r] = await banco.sql<{ id: string }>("INSERT INTO contato(empresa_id,tipo,proximo_passo,proximo_passo_data,proximo_passo_hora) VALUES($1,'retornar_depois','Ligar','2026-12-15','15:00') RETURNING id", [id])
  await banco.sql('UPDATE empresa_vinculo SET agenda_contato_id=$2 WHERE empresa_id=$1', [id, r.id])
  expect((await ler(id)).retornoCombinado).toEqual({ data: '2026-12-15', hora: '15:00' })
  await banco.sql("UPDATE contato SET proximo_passo_hora=NULL WHERE id=$1", [r.id])
  expect((await ler(id)).retornoCombinado).toEqual({ data: '2026-12-15', hora: null })
  await banco.sql('UPDATE empresa_vinculo SET agenda_contato_id=NULL,arquivada_em=now() WHERE empresa_id=$1', [id])
  expect((await lerGestor(id)).retornoCombinado).toBeNull()
})

test('vendedor que não é dono recebe as chaves novas vazias', async () => {
  const id = await empresa(c.outroId)
  await contato(id, 'nao_atendeu', '2026-12-01T10:00:00-03:00', '1133334444')
  const [{ dados }] = await banco.sql<{ dados: Record<string, unknown> }>(`WITH identidade AS MATERIALIZED (SELECT set_config('app.usuario_id',$1,true))
    SELECT r.dados FROM identidade, empresa_resumos_base(ARRAY[$2::uuid]) r`, [c.vendedorId, id])
  expect(dados).toMatchObject({ telefones: [], telefonesRiscados: [], telefonesTentativas: {}, tentativas: null, retornoCombinado: null })
})

test('prospeccao_pessoal traz tentativas no card', async () => {
  const id = await empresa()
  await contato(id, 'nao_atendeu', '2026-12-01T10:00:00-03:00')
  const r = await banco.comoUsuario(c.vendedorId, async e => (await e<{ r: { empresas: Resumo[] } }>("SELECT prospeccao_pessoal('{}'::jsonb) r")).linhas[0].r)
  expect(r.empresas.find(x => x.id === id)).toMatchObject({ tentativas: 1 })
})
