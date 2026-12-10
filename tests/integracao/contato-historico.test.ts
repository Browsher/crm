import { contatoDireto } from './fixtures/contato-direto'
import { vincularGrupoAtivo } from './grupos-fixtures'
import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { lerHistorico } from '@/src/features/contato/historico'
import { criarBancoDeTeste, criarUsuario, type BancoDeTeste } from './ajuda'

let banco: BancoDeTeste
let gestor: string
let vendedorA: string
let vendedorB: string
let empresa: string

beforeAll(async () => {
  banco = await criarBancoDeTeste()
  gestor = await criarUsuario(banco, 'gestor', 'Gestor')
  vendedorA = await criarUsuario(banco, 'vendedor', 'VendedorA')
  vendedorB = await criarUsuario(banco, 'vendedor', 'VendedorB')
  const [linha] = await banco.sql<{ id: string }>(
    `INSERT INTO empresa (cnpj, razao_social, telefone)
     VALUES ('11222333000181', 'Aurora Comercio LTDA', '11987654321') RETURNING id`,
  )
  empresa = linha.id
  await vincularGrupoAtivo(banco,[empresa])
})
afterAll(async () => {
  await banco.derrubar()
})

beforeEach(async () => {
  await banco.sql('DELETE FROM empresa_atendimento_operacao; DELETE FROM empresa_vinculo; DELETE FROM contato')
  await banco.sql('DELETE FROM empresa_fila')
})

// `definir_auditoria` sobrescreve criado_em E criado_por no INSERT
// (0003_auditoria.sql:8-9), então contato semeado por `banco.sql` nasce sem
// autor e com o now() da transação da semeadura. Teste que dependa de autor ou
// de ordem no tempo tem que escrever pelo caminho de verdade, em transações
// separadas — é o que dá dois now() diferentes.
async function registrar(usuarioId:string,nota:string) {
  const r=await contatoDireto(banco,usuarioId,empresa,{tipo:'nao_atendeu',nota,proximoPasso:null,proximoPassoData:null})
  return r.ok?'ok':r.motivo
}

async function darPosseA(usuarioId: string): Promise<void> {
  await banco.sql("INSERT INTO empresa_vinculo(empresa_id,vendedor_id,origem_inicial) VALUES($1,$2,'legado') ON CONFLICT(empresa_id) DO UPDATE SET vendedor_id=excluded.vendedor_id",[empresa,usuarioId])
  await banco.sql(
    `INSERT INTO empresa_fila (empresa_id, vendedor_id, primeira_reserva_em)
     VALUES ($1, $2, now())
     ON CONFLICT (empresa_id) DO UPDATE
        SET vendedor_id = excluded.vendedor_id, reservado_por = NULL, reservado_ate = NULL`,
    [empresa, usuarioId],
  )
}

describe('lerHistorico', () => {
  test('empresa sem contato devolve lista vazia, e nao falha', async () => {
    await darPosseA(vendedorA)
    const r = await lerHistorico(vendedorA, empresa)
    expect(r).toEqual({ ok: true, contatos: [], marcacoes: [] })
  })

  test('devolve do mais recente para tras, com o nome do autor', async () => {
    await darPosseA(vendedorA)
    expect(await registrar(vendedorA, 'primeiro')).toBe('ok')
    expect(await registrar(vendedorA, 'segundo')).toBe('ok')
    const r = await lerHistorico(vendedorA, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos.map((c) => c.nota)).toEqual(['segundo', 'primeiro'])
    expect(r.contatos[0].autor).toBe('VendedorA')
  })

  test('proximo passo vem como texto YYYY-MM-DD, sem ambiguidade de Date', async () => {
    await darPosseA(vendedorA)
    await contatoDireto(banco,vendedorA,empresa,{tipo:'nao_atendeu',nota:null,proximoPasso:'Mandar orcamento',proximoPassoData:'2026-10-01'})
    const r = await lerHistorico(vendedorA, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos[0].proximoPassoData).toBe('2026-10-01')
  })

  test('quem nao esta com a empresa recebe lista vazia pela RLS, nao erro', async () => {
    await darPosseA(vendedorA)
    await banco.sql('INSERT INTO contato (empresa_id, tipo, criado_por) VALUES ($1, $2, $3)', [
      empresa,
      'nao_atendeu',
      vendedorA,
    ])
    const r = await lerHistorico(vendedorB, empresa)
    expect(r).toEqual({ ok: true, contatos: [], marcacoes: [] })
  })
})

// Achado da verificação manual: o histórico mostrava "sistema" como autor.
// `criado_por` está gravado; quem some é o NOME, porque `usuario_ler` é
// `pode_ler() AND (id = usuario_atual() OR eh_gestor())` — o vendedor B não lê
// a linha de `usuario` do vendedor A, e o LEFT JOIN devolve nulo.
//
// É o consumidor que faltava para `usuario_publico`, que a fundacao registrou
// como "fica fora até ter consumidor".
describe('o autor atravessa a troca de dono junto com o contato', () => {
  test('vendedor B le o NOME do vendedor A no contato que A escreveu', async () => {
    await darPosseA(vendedorA)
    await registrar(vendedorA, 'liguei e nao atenderam')
    await darPosseA(vendedorB)
    const r = await lerHistorico(vendedorB, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos).toHaveLength(1)
    expect(r.contatos[0].autor).toBe('VendedorA')
  })

  test('o gestor tambem le o nome', async () => {
    await darPosseA(vendedorA)
    await registrar(vendedorA, 'nota qualquer')
    const r = await lerHistorico(gestor, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos[0].autor).toBe('VendedorA')
  })
})

// Fatia 2: o histórico traz o número usado, a hora e as marcações de número.
describe('tentativas no histórico', () => {
  test('contato traz número, canal e hora', async () => {
    await darPosseA(vendedorA)
    await contatoDireto(banco, vendedorA, empresa, { tipo: 'retornar_depois', nota: null, proximoPasso: 'Ligar', proximoPassoData: '2026-12-15', proximoPassoHora: '15:00', telefone: '11987654321', canal: 'ligacao' })
    const r = await lerHistorico(vendedorA, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos[0]).toMatchObject({ telefone: '11987654321', canal: 'ligacao', proximoPassoHora: '15:00' })
  })

  test('marcações vêm à parte, com autor, sem entrar em contatos', async () => {
    await darPosseA(vendedorA)
    await banco.comoUsuario(vendedorA, e => e("SELECT telefone_marcar($1,'11987654321','nao_existe')", [empresa]))
    await banco.comoUsuario(vendedorA, e => e("SELECT telefone_desmarcar($1,'11987654321')", [empresa]))
    const r = await lerHistorico(vendedorA, empresa)
    if (!r.ok) throw new Error('esperava sucesso')
    expect(r.contatos).toEqual([])
    expect(r.marcacoes).toEqual([
      { id: expect.any(String), telefone: '11987654321', acao: 'desfez', motivo: null, criadoEm: expect.any(Date), autor: 'VendedorA' },
      { id: expect.any(String), telefone: '11987654321', acao: 'marcou', motivo: 'nao_existe', criadoEm: expect.any(Date), autor: 'VendedorA' },
    ])
    expect((await lerHistorico(gestor, empresa))).toMatchObject({ ok: true, marcacoes: [{ autor: 'VendedorA' }, { autor: 'VendedorA' }] })
  })

  test('quem não lê a empresa não vê as marcações', async () => {
    await darPosseA(vendedorA)
    await banco.comoUsuario(vendedorA, e => e("SELECT telefone_marcar($1,'11987654321','outra_empresa')", [empresa]))
    expect(await lerHistorico(vendedorB, empresa)).toEqual({ ok: true, contatos: [], marcacoes: [] })
  })
})
