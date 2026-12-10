// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ResumoEmpresa, SituacaoEmpresa } from '@/src/lib/empresa-visual'
import { avisoDoDestino, consultaDaPagina, consumirPedido, destinoContinuar, guardarOrdem, interpretarPedido, lerOrdem, lerPedidoBruto, ordemDaPagina, pedidoDepoisDe, pedirProxima, proximaDaOrdem, retirarAvisoDaOrdem } from './proxima'

function empresa(id: string, situacao: SituacaoEmpresa, negociacaoId: string | null = null): ResumoEmpresa {
  return { referencia: { tipo: 'cadastro', empresaId: id }, id, nome: 'Empresa ' + id, cnpj: null, cnae: null, atividade: null, bairro: null, cidade: null, uf: null, origens: ['banco'], recebidaEm: null, situacao, versao: 2, negociacaoId }
}
beforeEach(() => sessionStorage.clear())
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers() })

test('ordemDaPagina guarda só iniciar e continuar, na ordem da página', () => {
  const pagina = [empresa('a', 'a_contatar'), empresa('n', 'em_negociacao', 'n1'), empresa('t', 'atendimento'), empresa('s', 'sem_interesse'), empresa('i', 'indisponivel')]
  expect(ordemDaPagina(pagina, '/fila/localizar?pagina=1&pesquisado=1')).toEqual({
    consulta: '/fila/localizar?pagina=1&pesquisado=1',
    itens: [{ empresaId: 'a', tipo: 'iniciar' }, { empresaId: 't', tipo: 'continuar' }],
  })
})

test('proximaDaOrdem devolve o seguinte e null no último, sem ordem ou sem o atual', () => {
  const ordem = { consulta: 'c', itens: [{ empresaId: 'a', tipo: 'iniciar' as const }, { empresaId: 'b', tipo: 'continuar' as const }] }
  expect(proximaDaOrdem(ordem, 'a')).toEqual({ empresaId: 'b', tipo: 'continuar' })
  expect(proximaDaOrdem(ordem, 'b')).toBeNull()
  expect(proximaDaOrdem(null, 'a')).toBeNull()
  expect(proximaDaOrdem(ordem, 'x')).toBeNull()
})

test('destinoContinuar fica quando ainda há acionáveis e segue só com 0 e página seguinte', () => {
  expect(destinoContinuar(2, 1, 45)).toBe('ficar')
  expect(destinoContinuar(0, 1, 45)).toBe('seguinte')
  expect(destinoContinuar(0, 3, 45)).toBe('ficar')
})

test('consumirPedido devolve uma vez e ignora outra consulta', () => {
  vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') })
  const pedido = { consulta: '/fila/localizar?pagina=1&pesquisado=1', empresaId: 'b', aviso: null }
  pedirProxima(pedido)
  expect(sessionStorage.getItem('crm:proxima-localizar:v1')).not.toBeNull()
  expect(consumirPedido(pedido.consulta)).toEqual({ ...pedido, criadoEm: Date.now() })
  expect(consumirPedido(pedido.consulta)).toBeNull()
  pedirProxima(pedido)
  expect(consumirPedido('/fila/localizar?pagina=2&pesquisado=1')).toBeNull()
  expect(consumirPedido(pedido.consulta)).toBeNull()
})

// Um pedido velho nunca inicia a próxima sem um clique novo do vendedor.
test('pedido com mais de 30 s, sem data ou com data no futuro é ignorado e sai da sessão', () => {
  vi.useFakeTimers({ now: new Date('2026-12-10T12:00:00Z') })
  const consulta = '/fila/localizar?pagina=1&pesquisado=1'
  pedirProxima({ consulta, empresaId: 'b', aviso: null })
  const criadoEm = Date.now()
  expect(JSON.parse(lerPedidoBruto()!)).toEqual({ consulta, empresaId: 'b', aviso: null, criadoEm })
  vi.advanceTimersByTime(30_000)
  expect(interpretarPedido(lerPedidoBruto(), consulta)).toEqual({ consulta, empresaId: 'b', aviso: null, criadoEm })
  vi.advanceTimersByTime(1)
  expect(interpretarPedido(lerPedidoBruto(), consulta)).toBeNull()
  expect(consumirPedido(consulta)).toBeNull()
  expect(lerPedidoBruto()).toBeNull()
  expect(interpretarPedido(JSON.stringify({ consulta, empresaId: 'b', aviso: null }), consulta)).toBeNull()
  expect(interpretarPedido(JSON.stringify({ consulta, empresaId: 'b', aviso: null, criadoEm: 'agora' }), consulta)).toBeNull()
  expect(interpretarPedido(JSON.stringify({ consulta, empresaId: 'b', aviso: null, criadoEm: Date.now() + 1000 }), consulta)).toBeNull()
})

test('avisoDoDestino', () => {
  expect(avisoDoDestino('SANTA SECURITY', { tipo: 'funil', negociacaoId: 'n1' }, {})).toEqual({ texto: 'SANTA SECURITY foi para o Funil.', href: '/funil?negociacao=n1' })
  expect(avisoDoDestino('SANTA SECURITY', { tipo: 'sem_interesse' }, { origem: 'google', pagina: '3' })).toEqual({ texto: 'SANTA SECURITY foi para Sem interesse.', href: '/fila/localizar?origem=google&disponibilidade=sem_interesse&pagina=1' })
})

test('ordem guardada volta pela sessão e o aviso da abertura sai uma vez só', () => {
  expect(lerOrdem()).toBeNull()
  guardarOrdem({ consulta: 'c', itens: [{ empresaId: 'a', tipo: 'iniciar' }], aviso: { texto: 'X foi para o Funil.', href: '/funil?negociacao=n1' }, avisoPara: 'a' })
  expect(sessionStorage.getItem('crm:ordem-localizar:v1')).not.toBeNull()
  expect(lerOrdem()?.aviso?.texto).toBe('X foi para o Funil.')
  retirarAvisoDaOrdem()
  expect(lerOrdem()).toEqual({ consulta: 'c', itens: [{ empresaId: 'a', tipo: 'iniciar' }] })
})

test('sessão ilegível ou indisponível não quebra a ordem nem o pedido', () => {
  sessionStorage.setItem('crm:ordem-localizar:v1', '{')
  sessionStorage.setItem('crm:proxima-localizar:v1', '{"consulta":1}')
  expect(lerOrdem()).toBeNull()
  expect(consumirPedido('c')).toBeNull()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('negado') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('negado') })
  expect(() => guardarOrdem({ consulta: 'c', itens: [] })).not.toThrow()
  expect(() => pedirProxima({ consulta: 'c', empresaId: null, aviso: null })).not.toThrow()
  expect(lerOrdem()).toBeNull()
  expect(consumirPedido('c')).toBeNull()
})

test('pedidoDepoisDe usa a ordem desta consulta e, sem ela, pede o fim da página', () => {
  const filtros = { origem: 'banco', nome: 'Aurora', pagina: '2' }
  const consulta = consultaDaPagina(filtros)
  expect(consulta).toBe('/fila/localizar?origem=banco&nome=Aurora&pagina=2&pesquisado=1')
  const aviso = { texto: 'A foi para o Funil.', href: '/funil?negociacao=n1' }
  expect(pedidoDepoisDe('a', filtros, aviso)).toEqual({ consulta, empresaId: null, aviso })
  guardarOrdem({ consulta, itens: [{ empresaId: 'a', tipo: 'continuar' }, { empresaId: 'b', tipo: 'iniciar' }] })
  expect(pedidoDepoisDe('a', filtros, null)).toEqual({ consulta, empresaId: 'b', aviso: null })
  expect(pedidoDepoisDe('b', filtros, null)).toEqual({ consulta, empresaId: null, aviso: null })
  guardarOrdem({ consulta: consultaDaPagina({ ...filtros, pagina: '1' }), itens: [{ empresaId: 'a', tipo: 'continuar' }, { empresaId: 'b', tipo: 'iniciar' }] })
  expect(pedidoDepoisDe('a', filtros, null)).toEqual({ consulta, empresaId: null, aviso: null })
})
