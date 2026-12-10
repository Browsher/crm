import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, expect, test, vi } from 'vitest'
const m = vi.hoisted(() => ({ exigir: vi.fn() }))
vi.mock('@/src/server/autenticacao/guarda', () => ({ exigir: m.exigir }))
vi.mock('./modo', () => ({ ModoLigacao: (props: object) => <p data-modo={JSON.stringify(props)} /> }))
import Pagina from './page'

beforeEach(() => { vi.clearAllMocks(); m.exigir.mockResolvedValue({ usuarioId: 'eu' }) })
const props = (html: string) => JSON.parse(html.match(/data-modo="([^"]*)"/)![1].replace(/&quot;/g, '"'))

test('filtro inválido mostra a mensagem da Localizar e o link de volta', async () => {
  const html = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({ cnpj: 'abc' }) }))
  expect(html).toContain('role="alert"')
  expect(html).toContain('Um dos filtros é inválido. Limpe os filtros e tente novamente.')
  expect(html).toContain('href="/fila/localizar"')
  expect(html).toContain('Voltar para Localizar')
  expect(html).not.toContain('data-modo')
})

test('vendedor é exigido', async () => {
  m.exigir.mockRejectedValueOnce(new Error('sem sessão'))
  await expect(Pagina({ searchParams: Promise.resolve({ nicho: 'Restaurantes' }) })).rejects.toThrow('sem sessão')
  expect(m.exigir).toHaveBeenCalledWith('vendedor')
})

test('filtros válidos abrem o modo com disponível e o rótulo da rodada', async () => {
  const html = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({ nicho: 'Restaurantes', endereco: 'Savassi', semTelefone: 'incluir' }) }))
  expect(props(html)).toEqual({
    filtros: { nicho: 'Restaurantes', endereco: 'Savassi', disponibilidade: 'disponivel' },
    pularSemTelefone: false,
    rotuloFiltros: 'Minha prospecção: Restaurantes, Savassi',
  })
})

test.each([
  [{ endereco: 'Savassi' }, 'Minha prospecção: Savassi'],
  [{ nicho: 'Restaurantes' }, 'Minha prospecção: Restaurantes'],
  [{}, 'Minha prospecção'],
])('rótulo da rodada com %j', async (params, rotulo) => {
  const html = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve(params) }))
  expect(props(html).rotuloFiltros).toBe(rotulo)
  expect(props(html).pularSemTelefone).toBe(true)
})
