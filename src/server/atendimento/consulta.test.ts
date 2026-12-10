import { expect, test, vi } from 'vitest'
let linhas: unknown[] = []
vi.mock('../db/como-usuario', () => ({ comoUsuario: async (_id: string, trabalho: (e: unknown) => unknown) => trabalho(async () => ({ linhas })) }))
vi.mock('../cep/resolver', () => ({ resolverCeps: async () => new Map() }))
vi.mock('../empresas/detalhes', () => ({ lerDetalhesEmpresa: vi.fn() }))
import { lerEmpresasAtendimento } from './consulta'

const ID = '00000000-0000-4000-8000-000000000001'
function linha(telefone: string | null, empresa: Record<string, unknown> | null) {
  return { id: ID, cnpj: null, razao_social: 'Aurora', nome_fantasia: null, cnae_principal: null, contato_nome: null, telefone, email: null, cep: null,
    ultimo_id: null, nota: null, criado_em: null, proximo_passo: null, data: null, situacao_retorno: 'sem_data', situacao: 'atendimento', vencido: false, versao: 2, empresa }
}
async function telefones() {
  const r = await lerEmpresasAtendimento(ID)
  if (!r.ok) throw new Error('leitura recusada')
  return r.linhas[0].telefones
}

// Código publicado antes da 0064: o resumo ainda não tem a chave telefones. Até a migração,
// vale o principal que esta mesma linha já devolvia (telefone) antes da ligação rápida.
test('sem a chave telefones no resumo, Meu dia e Carteira caem no telefone principal; lista vazia da 0064 continua vazia', async () => {
  linhas = [linha('1133334444', { id: ID, situacao: 'atendimento', versao: 2 })]
  expect(await telefones()).toEqual(['1133334444'])
  linhas = [linha('1133334444', null)]
  expect(await telefones()).toEqual(['1133334444'])
  linhas = [linha(null, { id: ID, situacao: 'atendimento', versao: 2 })]
  expect(await telefones()).toEqual([])
  linhas = [linha('1133334444', { id: ID, situacao: 'atendimento', versao: 2, telefones: [] })]
  expect(await telefones()).toEqual([])
  linhas = [linha('1133334444', { id: ID, situacao: 'atendimento', versao: 2, telefones: ['1133334444', '11988887777'] })]
  expect(await telefones()).toEqual(['1133334444', '11988887777'])
})
