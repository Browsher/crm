import { expect, test, vi } from 'vitest'
import { lerTelefonesNegociacao, lerFunil, lerNegociacao, contarSemInteresse } from './consulta'
const resumos=vi.hoisted(()=>({ler:vi.fn()}))
vi.mock('@/src/server/atendimento/consulta',()=>({lerResumosEmpresas:resumos.ler}))
let linhas: unknown[] = []
let ultimaSql = ''
vi.mock('@/src/server/db/como-usuario', () => ({ comoUsuario: async (_id: string, trabalho: (e: unknown) => unknown) => trabalho(async (texto: string) => { ultimaSql = texto; return { linhas } }) }))
test('empresa acessível sem telefone permite atendimento, empresa inacessível retorna null', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  linhas = [{ empresa: null }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: [], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
  linhas = [{ empresa: { telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: '1133334444' } }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: '1133334444', telefonesRiscados: [], telefonesTentativas: {} })
  linhas = []
  expect(await lerTelefonesNegociacao(id, id)).toBeNull()
})

// Código publicado antes da 0064: o resumo ainda não tem a chave telefones. Até a migração,
// vale o principal que esta mesma leitura já devolvia antes da ligação rápida.
test('sem a chave telefones no resumo, o Funil cai no telefone principal; lista vazia da 0064 continua vazia', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  linhas = [{ telefone: '1133334444', empresa: { nome: 'Aurora' } }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: ['1133334444'], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
  expect(ultimaSql).toMatch(/SELECT e\.telefone,/)
  linhas = [{ telefone: '1133334444', empresa: null }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: ['1133334444'], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
  linhas = [{ telefone: null, empresa: { nome: 'Aurora' } }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: [], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
  linhas = [{ telefone: '1133334444', empresa: { telefones: [], contatoNome: null, whatsappConfirmado: null } }]
  expect(await lerTelefonesNegociacao(id, id)).toEqual({ telefones: [], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: [], telefonesTentativas: {} })
})

test('Funil enriquece em lotes de até100 e total não lê arquivo completo',async()=>{
 linhas=Array.from({length:101},(_,i)=>({id:String(i),empresaId:String(i),nome:'Empresa',cidade:null,etapa:'primeiro_contato'}))
 resumos.ler.mockImplementation(async(_id:string,ids:string[])=>({ok:true,empresas:ids.map(id=>({id,versao:7,situacao:'primeiro_contato',negociacaoId:id}))}))
 const r=await lerFunil('eu')
 expect(r).toHaveLength(101);expect(r[100].versao).toBe(7)
 expect(resumos.ler.mock.calls.map(c=>c[1].length)).toEqual([100,1])
 linhas=[{permitido:true,total:24}];expect(await contarSemInteresse('eu')).toEqual({ok:true,total:24})
 linhas=[{permitido:false,total:0}];expect(await contarSemInteresse('eu')).toEqual({ok:false,motivo:'sem_permissao'})
})

// Spec do Funil: o telefone fica no fluxo de atendimento (lerTelefonesNegociacao), sem
// ampliar a exposição no resumo. O resumo da 0064 traz telefones; o quadro e o detalhe não os repassam.
test('quadro e detalhe do Funil não levam telefones, contato nem selo do resumo', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  resumos.ler.mockResolvedValue({ ok: true, empresas: [{ id, versao: 3, situacao: 'primeiro_contato', negociacaoId: id, telefones: ['11977778888'], contatoNome: 'Maria', whatsappConfirmado: '11977778888',
    telefonesRiscados: [{ numero: '11966665555', motivo: 'nao_existe', por: 'Ana', em: '2026-12-09T10:00:00Z' }], telefonesTentativas: { '11977778888': { semResposta: 1, ultimaEm: '2026-12-09', falouEm: null } } }] })
  linhas = [{ id, empresaId: id, nome: 'Empresa', cidade: null, etapa: 'primeiro_contato', versao: 3 }]
  const [cartao] = await lerFunil('eu')
  linhas = [{ detalhe: { id, empresaId: id, nome: 'Empresa', etapa: 'primeiro_contato', historico: [] } }]
  const detalhe = await lerNegociacao('eu', id)
  for (const empresa of [cartao.empresa, detalhe!.empresa]) {
    expect(empresa).toMatchObject({ id, versao: 3 })
    expect(JSON.stringify(empresa)).not.toContain('11977778888')
    expect(empresa).not.toHaveProperty('contatoNome')
    expect(empresa).not.toHaveProperty('whatsappConfirmado')
    expect(empresa).not.toHaveProperty('telefonesRiscados')
    expect(empresa).not.toHaveProperty('telefonesTentativas')
  }
})

test('telefones da negociação trazem riscados e situação por número, com vazio quando o resumo é antigo', async () => {
  const id = '00000000-0000-4000-8000-000000000001'
  const riscados = [{ numero: '11966665555', motivo: 'outra_empresa', por: null, em: '2026-12-09T10:00:00Z' }]
  const situacao = { '1133334444': { semResposta: 2, ultimaEm: '2026-12-09', falouEm: null } }
  linhas = [{ empresa: { telefones: ['1133334444'], contatoNome: null, whatsappConfirmado: null, telefonesRiscados: riscados, telefonesTentativas: situacao } }]
  expect(await lerTelefonesNegociacao(id, id)).toMatchObject({ telefonesRiscados: riscados, telefonesTentativas: situacao })
  linhas = [{ empresa: { telefones: ['1133334444'], contatoNome: null, whatsappConfirmado: null } }]
  expect(await lerTelefonesNegociacao(id, id)).toMatchObject({ telefonesRiscados: [], telefonesTentativas: {} })
})
