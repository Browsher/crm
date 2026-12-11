import { expect, test } from 'vitest'
import { acaoEmpresa, detalhesSnapshot, resumoEmpresa, rotuloSituacao, type ResumoEmpresa, type SituacaoEmpresa } from './empresa-visual'

export const empresaTeste: ResumoEmpresa = { referencia: { tipo: 'cadastro', empresaId: 'empresa' }, id: 'empresa', nome: 'Loja', cnpj: null, cnae: null, atividade: null, bairro: null, cidade: null, uf: null, origens: ['google'], recebidaEm: null, situacao: 'a_contatar', versao: 7, negociacaoId: null }
test.each<[SituacaoEmpresa, string]>([['a_contatar','Iniciar atendimento'],['atendimento','Continuar atendimento'],['primeiro_contato','Abrir no funil'],['em_negociacao','Abrir no funil'],['proposta_enviada','Abrir no funil'],['cliente','Abrir na carteira'],['sem_interesse','Retomar atendimento']])('ação comum para %s', (situacao, rotulo) => {
  expect(acaoEmpresa({ ...empresaTeste, situacao, negociacaoId: 'negociacao' })?.rotulo).toBe(rotulo)
  expect(rotuloSituacao(situacao)).toBeTruthy()
})
test('snapshot e indisponibilidade não concedem ações, mesmo com ID global correspondente', () => {
  expect(acaoEmpresa({ ...empresaTeste, referencia: { tipo: 'busca', buscaId: 'busca', cnpj: '12345678000199' } })).toBeNull()
  expect(acaoEmpresa({ ...empresaTeste, situacao: 'indisponivel' })).toBeNull()
  expect(acaoEmpresa({ ...empresaTeste, situacao: 'arquivada', negociacaoId: 'historico' })).toBeNull()
  expect(rotuloSituacao('arquivada')).toBe('Arquivada')
  expect(acaoEmpresa({ ...empresaTeste, versao: null })).toBeNull()
  expect(acaoEmpresa({ ...empresaTeste, id: null })).toBeNull()
})
test('funil usa negociação e ausência não inventa destino', () => {
  expect(acaoEmpresa({ ...empresaTeste, situacao: 'em_negociacao', negociacaoId: 'a/b' })).toMatchObject({ href: '/funil?negociacao=a%2Fb' })
  expect(acaoEmpresa({ ...empresaTeste, situacao: 'em_negociacao' })).toBeNull()
})
test('continuação usa identidade explícita sem fallback global', () => {
  expect(acaoEmpresa({ ...empresaTeste, situacao: 'atendimento' })).toMatchObject({ href: '/fila/atendimento/empresa' })
})
test('resumoEmpresa preserva telefones, contato e selo', () => {
  const r = resumoEmpresa({ ...empresaTeste, telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
  expect(r).toMatchObject({ telefones: ['1133334444'], contatoNome: 'Maria', whatsappConfirmado: null })
})
test('resumoEmpresa preserva riscados, situação por número, contador e retorno combinado', () => {
  const extra = { telefonesRiscados: [{ numero: '11977776666', motivo: 'nao_existe' as const, por: 'Ana', em: '2026-12-09T10:00:00Z' }],
    telefonesTentativas: { '1133334444': { semResposta: 1, ultimaEm: '2026-12-09', falouEm: null } }, tentativas: 3, retornoCombinado: { data: '2026-12-15', hora: '15:00' } }
  expect(resumoEmpresa({ ...empresaTeste, ...extra })).toMatchObject(extra)
  const vazio = resumoEmpresa(empresaTeste)
  for (const chave of ['telefonesRiscados', 'telefonesTentativas', 'tentativas', 'retornoCombinado']) expect(Object.keys(vazio)).not.toContain(chave)
})
test('resumoEmpresa não cria os campos de telefone quando o resumo não os trouxe', () => {
  const r = resumoEmpresa(empresaTeste)
  expect(Object.keys(r)).not.toContain('telefones')
  expect(Object.keys(r)).not.toContain('contatoNome')
  expect(Object.keys(r)).not.toContain('whatsappConfirmado')
})
test('detalhesSnapshot usa a lista da busca como telefones e como telefones na origem', () => {
  const d = detalhesSnapshot({ telefones: ['1133334444', '11977776666'] }, { tipo: 'busca', buscaId: 'busca', cnpj: '12345678000199' })
  expect(d).toMatchObject({ telefones: ['1133334444', '11977776666'], telefonesOrigem: ['1133334444', '11977776666'] })
  expect(detalhesSnapshot({}, { tipo: 'busca', buscaId: 'busca', cnpj: '12345678000199' })).toMatchObject({ telefones: [], telefonesOrigem: [] })
})
