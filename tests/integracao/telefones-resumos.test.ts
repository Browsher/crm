import { afterAll, beforeAll, expect, test } from 'vitest'
import { criarBancoDeTeste, type BancoDeTeste } from './ajuda'
import { cenarioAtendimento, vincularEmpresaTeste } from './atendimento-fixtures'
import { contatoDireto } from './fixtures/contato-direto'
import { lerEmpresasAtendimento } from '@/src/server/atendimento/consulta'
import { lerTelefonesNegociacao } from '@/src/features/funil/consulta'

type Resumo = { id: string; telefones?: string[]; contatoNome?: string | null; whatsappConfirmado?: string | null }
let banco: BancoDeTeste
let c: Awaited<ReturnType<typeof cenarioAtendimento>>
const planos = new Map<string, string>()
let indice = 0
beforeAll(async () => {
  banco = await criarBancoDeTeste()
  c = await cenarioAtendimento(banco)
  for (const vendedor of [c.vendedorId, c.outroId]) {
    const [p] = await banco.sql<{ id: string }>("INSERT INTO google_planejamento(vendedor_id,dia,nicho,bairro,cidade,uf) VALUES($1,'2026-10-19','Armarinhos','Sé','São Paulo','SP') RETURNING id", [vendedor])
    planos.set(vendedor, p.id)
  }
})
afterAll(async () => { await banco?.derrubar() })

async function ler(ids: string[], usuario = c.vendedorId) {
  return banco.comoUsuario(usuario, async sql => (await sql<{ r: { ok: boolean; empresas?: Resumo[] } }>('SELECT empresas_resumos_ler($1::uuid[]) AS r', [ids])).linhas[0].r)
}
async function lerGestor(ids: string[]) {
  return banco.comoUsuario(c.gestorId, async sql => (await sql<{ r: { ok: boolean; empresas?: Resumo[] } }>('SELECT gestor_empresas_resumos_ler($1::uuid[]) AS r', [ids])).linhas[0].r)
}
async function empresa(dono: string, nome: string) {
  const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone,contato_nome) VALUES($1,'1133334444','Maria') RETURNING id", [nome])
  await vincularEmpresaTeste(banco, e.id, dono, 'legado')
  return e.id
}
async function entregaGoogle(vendedor: string, empresaId: string, dados: Record<string, unknown>, opcoes: { canais?: string[]; diasAtras?: number } = {}) {
  await banco.sql(`INSERT INTO google_resultado(planejamento_id,indice,empresa_id,dados,situacao,entregue_em,canais_verificados)
    VALUES($1,$2,$3,$4,'entregue',now()-make_interval(days=>$5::integer),$6::text[])`,
  [planos.get(vendedor), ++indice, empresaId, JSON.stringify(dados), opcoes.diasAtras ?? 0, opcoes.canais ?? []])
}

test('dono recebe a lista sem repetição, principal primeiro, depois cadastrais, depois Google mais recente', async () => {
  const id = await empresa(c.vendedorId, 'Lista completa')
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"1133334444\",\"11977776666\"]')", [id])
  await entregaGoogle(c.vendedorId, id, { telefone: '+55 (11) 98888-7777' }, { canais: ['whatsapp'], diasAtras: 2 })
  await entregaGoogle(c.vendedorId, id, { telefones: ['11955554444', '123'] })
  const [e] = (await ler([id])).empresas!
  expect(e.telefones).toEqual(['1133334444', '11977776666', '11955554444', '11988887777'])
  expect(e.contatoNome).toBe('Maria')
  expect(e.whatsappConfirmado).toBe('11988887777')
})

test('entrega antiga sem lote e validada também confirma WhatsApp', async () => {
  const id = await empresa(c.vendedorId, 'Validada antiga')
  await entregaGoogle(c.vendedorId, id, { telefone: '11999990601', validado: true }, { diasAtras: 3 })
  await entregaGoogle(c.vendedorId, id, { telefone: '11999990602' }, { diasAtras: 1 })
  expect((await ler([id])).empresas![0].whatsappConfirmado).toBe('11999990601')
})

test('gestor recebe os três campos', async () => {
  const id = await empresa(c.vendedorId, 'Lida pelo gestor')
  expect((await lerGestor([id])).empresas![0]).toMatchObject({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
})

test('a base esvazia os três campos para quem não é gestor nem dono', async () => {
  const alheia = await empresa(c.outroId, 'Alheia')
  await entregaGoogle(c.outroId, alheia, { telefone: '11966665555' }, { canais: ['whatsapp'] })
  const lerBase = (usuario: string) => banco.sql<{ dados: Record<string, unknown> }>(`WITH identidade AS MATERIALIZED (SELECT set_config('app.usuario_id',$1,true))
    SELECT r.dados FROM identidade, empresa_resumos_base(ARRAY[$2::uuid]) r`, [usuario, alheia])
  const [{ dados }] = await lerBase(c.vendedorId)
  expect(dados).toMatchObject({ telefones: [], contatoNome: null, whatsappConfirmado: null })
  const [{ dados: doDono }] = await lerBase(c.outroId)
  expect(doDono).toMatchObject({ telefones: ['1133334444', '11966665555'], contatoNome: 'Maria', whatsappConfirmado: '11966665555' })
})

test('entrega do Google de outro vendedor não entra na lista do dono', async () => {
  const id = await empresa(c.vendedorId, 'Entrega alheia')
  await entregaGoogle(c.outroId, id, { telefone: '11911112222' }, { canais: ['whatsapp'] })
  const [e] = (await ler([id])).empresas!
  expect(e.telefones).not.toContain('11911112222')
  expect(e.telefones).toEqual(['1133334444'])
  expect(e.whatsappConfirmado).toBeNull()
})

test('prospeccao_pessoal traz os três campos na linha da empresa', async () => {
  const id = await empresa(c.vendedorId, 'Pessoal')
  const r = await banco.comoUsuario(c.vendedorId, async sql => (await sql<{ r: { empresas: Record<string, unknown>[] } }>("SELECT prospeccao_pessoal('{}'::jsonb) r")).linhas[0].r)
  expect(r.empresas.find(e => e.id === id)).toMatchObject({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
})

test('empresa sem contato chega com contatoNome nulo', async () => {
  const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(razao_social,telefone) VALUES('Sem contato','1133334444') RETURNING id")
  await vincularEmpresaTeste(banco, e.id, c.vendedorId, 'legado')
  expect((await ler([e.id])).empresas![0].contatoNome).toBeNull()
})

test('a ficha traz a lista completa em telefones e a lista cadastral em telefonesOrigem', async () => {
  const id = await empresa(c.vendedorId, 'Ficha com Google')
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"11955554444\"]')", [id])
  await entregaGoogle(c.vendedorId, id, { telefone: '11944443333' })
  const r = await banco.comoUsuario(c.vendedorId, async sql => (await sql<{ r: { ok: boolean; dados: { telefones: string[]; telefonesOrigem: string[] } } }>('SELECT empresa_detalhes_ler($1) AS r', [id])).linhas[0].r)
  expect(r.dados.telefones).toEqual(['1133334444', '11955554444', '11944443333'])
  expect(r.dados.telefonesOrigem).toEqual(['11955554444'])
  expect(r.dados.telefonesOrigem).not.toContain('11944443333')
})

test('lerEmpresasAtendimento devolve a lista de telefones', async () => {
  const id = await empresa(c.vendedorId, 'Meu dia')
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"11977776666\"]')", [id])
  await entregaGoogle(c.vendedorId, id, { telefone: '11977776666' }, { canais: ['whatsapp'] })
  const r = await lerEmpresasAtendimento(c.vendedorId)
  const linha = r.ok ? r.linhas.find(l => l.id === id) : undefined
  expect(linha?.telefones).toEqual(['1133334444', '11977776666'])
  expect(linha?.whatsappConfirmado).toBe('11977776666')
})

test('Funil devolve a lista, o contato e o selo da negociação', async () => {
  const id = await empresa(c.vendedorId, 'No funil')
  expect(await contatoDireto(banco, c.vendedorId, id, { tipo: 'interessado', nota: 'Quer proposta', proximoPasso: null, proximoPassoData: null })).toMatchObject({ ok: true })
  const [{ id: negociacaoId }] = await banco.sql<{ id: string }>('SELECT id FROM negociacao WHERE empresa_id=$1', [id])
  expect(await lerTelefonesNegociacao(c.vendedorId, negociacaoId)).toEqual({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
  expect(await lerTelefonesNegociacao(c.outroId, negociacaoId)).toBeNull()
})
