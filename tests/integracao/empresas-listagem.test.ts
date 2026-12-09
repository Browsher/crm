import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { aplicarFiltrosEmpresas, lerConsulta, POR_PAGINA } from '@/src/features/empresas/consulta'
import { listarEmpresas, listarOpcoesEmpresas } from '@/src/features/empresas/listagem'
import { criarBancoDeTeste, criarUsuario, type BancoDeTeste } from './ajuda'
import { comoUsuario } from '@/src/server/db/como-usuario'
import { lerResumosEmpresas } from '@/src/server/atendimento/consulta'
import type { ResumoEmpresaGestor } from '@/src/lib/empresa-visual'
import { vincularGrupoAtivo } from './grupos-fixtures'
import { lerResumosEmpresasGestor } from '@/src/server/empresas/resumos-gestor'

let banco: BancoDeTeste
let gestor: string
let vendedor: string

// O CHECK da 0014 exige a forma de 14 caracteres, não o dígito verificador —
// quem confere o DV é a importação. Um CNPJ por índice basta aqui.
function cnpjDe(i: number): string {
  return `1122233300${String(i).padStart(4, '0')}`
}

beforeAll(async () => {
  banco = await criarBancoDeTeste()
  gestor = await criarUsuario(banco, 'gestor', 'Gestor')
  vendedor = await criarUsuario(banco, 'vendedor', 'Vendedor')
  await banco.sql(
    "INSERT INTO cep (cep, localidade, uf, ibge) VALUES ('01310100', 'São Paulo', 'SP', '3550308')",
  )
  await banco.sql(
    `INSERT INTO empresa (cnpj, razao_social, nome_fantasia, telefone, cep)
     VALUES ($1, 'Iluminação São João', 'LÂMPADAS Ltda', '11987654321', '01310100'),
            ($2, 'Beta Comercio', NULL, '1133334444', '99999999'),
            ($3, 'Gama 100% Luz', NULL, '1133335555', NULL)`,
    [cnpjDe(1), cnpjDe(2), cnpjDe(3)],
  )
})
afterAll(async () => {
  await banco.derrubar()
})

describe('listarEmpresas: busca', () => {
  test('sem termo, traz todas, em ordem de razão social', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({}))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(3)
    expect(r.linhas.map((l) => l.razaoSocial)).toEqual([
      'Beta Comercio',
      'Gama 100% Luz',
      'Iluminação São João',
    ])
  })

  test('acha "São" digitando "sao joao", sem acento e em minúscula', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: 'sao joao' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map((l) => l.razaoSocial)).toEqual(['Iluminação São João'])
  })

  test('acha pelo nome fantasia acentuado', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: 'lampadas' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(1)
  })

  test('CNPJ inteiro acha a empresa', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '11.222.333/0000-01' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map((l) => l.cnpj)).toEqual([cnpjDe(1)])
  })

  // O motivo de busca não conter o CNPJ: pedaço de CNPJ casaria empresa
  // nenhuma a ver, e casaria diferente conforme o nome fantasia da vizinha.
  // Abaixo da raiz de oito, o termo não identifica empresa nenhuma.
  test('pedaço curto de CNPJ não acha ninguém', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '1122' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(0)
  })

  test('% digitado é literal, não coringa', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '100%' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map((l) => l.razaoSocial)).toEqual(['Gama 100% Luz'])
  })

  test('_ digitado é literal, não coringa', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '_' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(0)
  })
})

// Reprovado na verificação manual de 2026-09-09: o gestor digitou a raiz e não
// achou nada, apesar de a base ter estabelecimentos com aquela raiz. A raiz é
// como se procura a EMPRESA; o CNPJ inteiro é como se procura UM
// ESTABELECIMENTO dela.
describe('listarEmpresas: busca por raiz de CNPJ', () => {
  const RAIZ = '44555666'
  const MATRIZ = `${RAIZ}000195`

  beforeAll(async () => {
    await banco.sql(
      `INSERT INTO empresa (cnpj, razao_social, telefone)
       VALUES ($1, 'Delta Matriz', '1140000001'),
              ($2, 'Delta Filial Norte', '1140000002'),
              ($3, 'Delta Filial Sul', '1140000003')`,
      [MATRIZ, `${RAIZ}000276`, `${RAIZ}000357`],
    )
  })

  test('a raiz acha todos os estabelecimentos da empresa', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: RAIZ }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(3)
    expect(r.linhas.map((l) => l.razaoSocial)).toEqual([
      'Delta Filial Norte',
      'Delta Filial Sul',
      'Delta Matriz',
    ])
  })

  test('a raiz com pontuação acha o mesmo', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '44.555.666' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(3)
  })

  test('o CNPJ inteiro e formatado acha só aquele estabelecimento', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '44.555.666/0001-95' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map((l) => l.cnpj)).toEqual([MATRIZ])
  })

  // O prefixo é filtrado para [0-9A-Z], então nenhum metacaractere de LIKE
  // sobrevive até a consulta — mas a catraca fica escrita.
  test('prefixo não vira coringa', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: '44555666%' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(0)
  })
})

describe('listarEmpresas: endereço', () => {
  test('CEP resolvido traz cidade e UF', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: 'sao joao' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas[0]).toMatchObject({ cep: '01310100', localidade: 'São Paulo', uf: 'SP' })
  })

  // Os três estados são diferentes na tela, então são diferentes aqui.
  test('CEP não encontrado na base: o CEP fica, cidade e UF vêm nulas', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: 'beta' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas[0]).toMatchObject({ cep: '99999999', localidade: null, uf: null })
  })

  test('empresa sem CEP: os três nulos', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ q: 'gama' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas[0]).toMatchObject({ cep: null, localidade: null, uf: null })
  })
})

describe('listarEmpresas: paginação', () => {
  // Contado no banco, não somado à mão: o número escrito literalmente acoplava
  // este describe à quantidade de fixtures dos outros, e quebrava quando um
  // deles ganhava uma linha. Contar aqui prova o que interessa — que a janela
  // do count(*) OVER () concorda com a tabela inteira.
  let naBase: number

  // Razão social repetida de propósito: sem desempate por id, a ordem entre
  // linhas iguais fica indefinida e a página 2 repete ou pula.
  beforeAll(async () => {
    const cnpjs = Array.from({ length: POR_PAGINA + 5 }, (_, i) => cnpjDe(i + 10))
    await banco.sql(
      `INSERT INTO empresa (cnpj, razao_social, telefone)
       SELECT unnest($1::text[]), 'Zeta Repetida', '1133330000'`,
      [cnpjs],
    )
    const [linha] = await banco.sql<{ n: string }>('SELECT count(*)::text AS n FROM empresa')
    naBase = Number(linha.n)
  })

  test('a primeira página traz POR_PAGINA linhas e o total de todas', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({}))
    if (!r.ok) throw new Error(r.motivo)
    expect(naBase).toBeGreaterThan(POR_PAGINA)
    expect(r.linhas).toHaveLength(POR_PAGINA)
    expect(r.total).toBe(naBase)
  })

  test('a segunda página não repete nem pula linha da primeira', async () => {
    const um = await listarEmpresas(gestor, lerConsulta({ pagina: '1' }))
    const dois = await listarEmpresas(gestor, lerConsulta({ pagina: '2' }))
    if (!um.ok || !dois.ok) throw new Error('listagem falhou')
    const ids = [...um.linhas, ...dois.linhas].map((l) => l.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toHaveLength(naBase)
  })

  test('página além do fim vem vazia, sem erro', async () => {
    const r = await listarEmpresas(gestor, lerConsulta({ pagina: '99' }))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas).toEqual([])
  })
})

describe('listarEmpresas: quem pode ler', () => {
  // A política é gestor-só nesta fatia, porque não há posse para mascarar.
  // Vendedor não recebe erro: recebe nenhuma linha, que é o que a RLS faz.
  test('vendedor não vê empresa nenhuma', async () => {
    const r = await listarEmpresas(vendedor, lerConsulta({}))
    if (!r.ok) throw new Error(r.motivo)
    expect(r.total).toBe(0)
  })
})

describe('listarEmpresas: filtros combinados', () => {
  beforeAll(async () => {
    await banco.sql(
      `INSERT INTO cep (cep, bairro, localidade, uf, ibge) VALUES
       ('30110000', 'Savassi', 'Belo Horizonte', 'MG', '3106200'),
       ('13010000', 'Centro', 'Campinas', 'SP', '3509502'),
       ('03104000', 'Mooca', 'São Paulo', 'SP', '3550308')`,
    )
    await banco.sql(
      `INSERT INTO empresa (cnpj, razao_social, telefone, cep, cnae_principal) VALUES
       ($1, 'Filtro Belo Horizonte', '1133300201', '30110000', '4742300'),
       ($2, 'Filtro Campinas', '1133300202', '13010000', '4742300'),
       ($3, 'Filtro Mooca sem CNAE', '1133300203', '03104000', NULL)`,
      [cnpjDe(201), cnpjDe(202), cnpjDe(203)],
    )
  })

  test('cada filtro restringe no banco e a interseção usa AND', async () => {
    const consulta = aplicarFiltrosEmpresas(lerConsulta({ q: 'Filtro' }), {
      cnae: '4742300',
      uf: 'MG',
      cidade: '3106200',
      bairro: 'Savassi',
    })
    const r = await listarEmpresas(gestor, consulta)
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map(linha => linha.razaoSocial)).toEqual(['Filtro Belo Horizonte'])
  })

  test.each([
    [{ cnae: '4742300', uf: null, cidade: null, bairro: null }, ['Filtro Belo Horizonte', 'Filtro Campinas']],
    [{ cnae: null, uf: 'SP', cidade: null, bairro: null }, ['Filtro Campinas', 'Filtro Mooca sem CNAE']],
    [{ cnae: null, uf: 'SP', cidade: '3550308', bairro: null }, ['Filtro Mooca sem CNAE']],
    [{ cnae: null, uf: 'MG', cidade: '3106200', bairro: 'Savassi' }, ['Filtro Belo Horizonte']],
  ] as const)('restringe pelo filtro %j', async (filtros, esperadas) => {
    const r = await listarEmpresas(
      gestor,
      aplicarFiltrosEmpresas(lerConsulta({ q: 'Filtro' }), { ...filtros }),
    )
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map(linha => linha.razaoSocial)).toEqual([...esperadas])
  })

  test('CNAE não informado seleciona somente empresas sem CNAE', async () => {
    const consulta = aplicarFiltrosEmpresas(lerConsulta({ q: 'Filtro' }), {
      cnae: 'nao_informado',
      uf: 'SP',
      cidade: '3550308',
      bairro: 'Mooca',
    })
    const r = await listarEmpresas(gestor, consulta)
    if (!r.ok) throw new Error(r.motivo)
    expect(r.linhas.map(linha => linha.razaoSocial)).toEqual(['Filtro Mooca sem CNAE'])
  })

  test('opções respeitam as dependências de estado e cidade', async () => {
    const semLocal = await listarOpcoesEmpresas(gestor, null, null)
    const emSp = await listarOpcoesEmpresas(gestor, 'SP', null)
    const emSaoPaulo = await listarOpcoesEmpresas(gestor, 'SP', '3550308')
    if (!semLocal.ok || !emSp.ok || !emSaoPaulo.ok) throw new Error('opções negadas')
    expect(semLocal.opcoes).toContainEqual({ tipo: 'cnae', valor: 'nao_informado', rotulo: 'Não informado' })
    expect(semLocal.opcoes.some(opcao => opcao.tipo === 'cidade')).toBe(false)
    expect(emSp.opcoes).toContainEqual({ tipo: 'cidade', valor: '3550308', rotulo: 'São Paulo' })
    expect(emSp.opcoes.some(opcao => opcao.tipo === 'bairro')).toBe(false)
    expect(emSaoPaulo.opcoes).toContainEqual({ tipo: 'bairro', valor: 'Mooca', rotulo: 'Mooca' })
  })
})

describe('gestor compartilha o resumo real sem comandos de vendedor', () => {
  let empresa: string
  beforeAll(async () => {
    const [e] = await banco.sql<{ id: string }>("INSERT INTO empresa(cnpj,razao_social,nome_fantasia,telefone,cnae_principal) VALUES('77889900000122','Contrato Gestor Razão','Contrato Gestor Fantasia','11988887777','4742300') RETURNING id")
    empresa = e.id
    await vincularGrupoAtivo(banco, [empresa])
    await banco.sql("INSERT INTO empresa_vinculo(empresa_id,vendedor_id,origem_inicial) VALUES($1,$2,'banco')", [empresa,vendedor])
  })
  const ler = (usuario: string, ids: (string | null)[] | null) => comoUsuario(usuario, async sql => (await sql<{ r: { ok: boolean; motivo?: string; empresas: ResumoEmpresaGestor[] } }>('SELECT gestor_empresas_resumos_ler($1::uuid[]) AS r',[ids])).linhas[0].r)
  test('lote, lista e vendedor têm dados e estados iguais em todo o ciclo; cliente exige venda', async () => {
    const conferir = async (situacao: string) => {
      const pessoal = await lerResumosEmpresas(vendedor,[empresa])
      const gerencial = await lerResumosEmpresasGestor(gestor,[empresa,empresa])
      expect(pessoal.ok).toBe(true)
      if (!pessoal.ok) throw new Error(pessoal.motivo)
      if (!gerencial.ok) throw new Error(gerencial.motivo)
      expect(gerencial.empresas).toHaveLength(1)
      expect(gerencial.empresas[0]).toEqual({ ...pessoal.empresas[0], versao: null, responsavel: { id:vendedor,nome:'Vendedor',ativo:true } })
      expect(gerencial.empresas[0].situacao).toBe(situacao)
      const lista = await listarEmpresas(gestor,lerConsulta({ q:'Contrato Gestor' }))
      if (!lista.ok) throw new Error(lista.motivo)
      expect(lista.linhas[0]).toMatchObject(gerencial.empresas[0])
      const detalhe = await comoUsuario(gestor,async sql => (await sql<{ r: { dados: ResumoEmpresaGestor } }>('SELECT empresa_detalhes_ler($1) AS r',[empresa])).linhas[0].r)
      expect(gerencial.empresas[0].telefones).toEqual(['11988887777'])
      expect(detalhe.dados).toMatchObject({ ...gerencial.empresas[0], telefonesOrigem: [] })
    }
    await conferir('a_contatar')
    await banco.sql('INSERT INTO empresa_fila(empresa_id,vendedor_id) VALUES($1,$2)',[empresa,vendedor])
    await conferir('atendimento')
    await banco.sql("INSERT INTO negociacao(empresa_id,vendedor_id,etapa) VALUES($1,$2,'primeiro_contato')",[empresa,vendedor])
    for (const etapa of ['primeiro_contato','em_negociacao','proposta_enviada']) {
      await banco.sql('UPDATE negociacao SET etapa=$2 WHERE empresa_id=$1',[empresa,etapa])
      await conferir(etapa)
    }
    await banco.sql("INSERT INTO venda(empresa_id,autor_id,data,valor_centavos,chave) VALUES($1,$2,(now() AT TIME ZONE 'America/Sao_Paulo')::date,100,gen_random_uuid())",[empresa,vendedor])
    await conferir('cliente')
    await banco.sql('UPDATE empresa_vinculo SET arquivada_em=now() WHERE empresa_id=$1',[empresa])
    await conferir('sem_interesse')
    await banco.sql('UPDATE usuario SET ativo=false WHERE id=$1',[vendedor])
    try {
      expect((await ler(gestor,[empresa])).empresas[0]).toMatchObject({situacao:'indisponivel',motivoIndisponibilidade:'responsavel_inativo',responsavel:{id:vendedor,ativo:false},versao:null})
    } finally { await banco.sql('UPDATE usuario SET ativo=true WHERE id=$1',[vendedor]) }
  })
  test('nega vendedor/inativo antes de vazio; limites, desconhecidos e helper privado', async () => {
    expect(await ler(vendedor,[])).toMatchObject({ok:false,motivo:'sem_permissao'})
    expect(await ler(gestor,[])).toEqual({ok:true,empresas:[]})
    expect(await ler(gestor,null)).toMatchObject({ok:false,motivo:'dados_invalidos'})
    expect(await ler(gestor,[null])).toMatchObject({ok:false,motivo:'dados_invalidos'})
    expect(await ler(gestor,Array.from({length:101},(_,i)=>`00000000-0000-4000-8000-${String(i).padStart(12,'0')}`))).toMatchObject({ok:false,motivo:'dados_invalidos'})
    expect(await ler(gestor,['00000000-0000-4000-8000-000000000000'])).toEqual({ok:true,empresas:[]})
    await expect(comoUsuario(gestor,sql=>sql('SELECT * FROM empresa_resumos_base($1::uuid[])',[[empresa]]))).rejects.toMatchObject({code:'42501'})
    const inativo=await criarUsuario(banco,'gestor','Gestor inativo')
    await banco.sql('UPDATE usuario SET ativo=false WHERE id=$1',[inativo])
    expect(await ler(inativo,[])).toMatchObject({ok:false,motivo:'sem_permissao'})
  })
})
