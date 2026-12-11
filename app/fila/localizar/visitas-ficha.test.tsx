import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
vi.mock('@/src/server/autenticacao/guarda', () => ({ exigir: async () => ({ usuarioId: 'eu' }) }))
vi.mock('@/src/features/fila/consulta', () => ({ clienteDaCarteira: async () => false, lerMinhasEmpresas: async () => ({ ok: true, carteira: [{ id: 'empresa' }] }) }))
vi.mock('@/src/features/contato/historico', () => ({ lerHistorico: async () => ({ ok: true, contatos: [], marcacoes: [] }) }))
vi.mock('../../carteira/[id]/ficha', () => ({ Ficha: ({ visita }: { visita: ReactNode }) => <>{visita}</> }))
vi.mock('./registrar-visita', () => ({ RegistrarVisita: ({ empresaId }: { empresaId: string }) => <span data-visita={empresaId} /> }))
// Import estático, não `await import` dentro do teste: o custo de transformar
// a página fica na coleta, fora dos 5 s do teste. `vi.mock` é içado.
import Pagina from '../../carteira/[id]/page'
test('ficha autorizada monta registro de visita', async () => {
  expect(renderToStaticMarkup(await Pagina({ params: Promise.resolve({ id: 'empresa' }) }))).toContain('data-visita="empresa"')
})
