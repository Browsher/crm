import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { detalhesSnapshot } from '@/src/lib/empresa-visual'
import { EmpresaDetalhes } from './empresa-detalhes'

test('Telefones na origem mostra a lista cadastral, não a lista completa do resumo', () => {
  const empresa = { ...detalhesSnapshot({ telefone: '1133334444' }, { tipo: 'cadastro', empresaId: 'e' }), telefones: ['1133334444', '11944443333'], telefonesOrigem: ['11977776666'] }
  const html = renderToStaticMarkup(<EmpresaDetalhes empresa={empresa} grupo="contato" />)
  expect(html).toContain('(11) 97777-6666')
  expect(html).not.toContain('(11) 94444-3333')
})

test('ficha sem telefonesOrigem (banco anterior à 0064) mostra o principal sem quebrar', () => {
  const empresa = { ...detalhesSnapshot({ telefone: '1133334444' }, { tipo: 'cadastro', empresaId: 'e' }), telefonesOrigem: undefined }
  const html = renderToStaticMarkup(<EmpresaDetalhes empresa={empresa as never} grupo="contato" />)
  expect(html).toContain('(11) 3333-4444')
})
