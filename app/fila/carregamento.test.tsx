import { expect, test } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import CarregandoGoogle from './google/loading'
import CarregandoBanco from './buscar/loading'

// "Planejar buscas" e "Buscar novas empresas" levavam segundos sem nenhuma
// resposta visual no celular: o toque parecia não ter clicado. O loading.tsx
// é pré-carregado pelo Link e aparece no instante do toque.
test.each([
  ['Buscas no Google', CarregandoGoogle],
  ['Banco de empresas', CarregandoBanco],
])('%s mostra carregamento imediato', (titulo, Carregando) => {
  const html = renderToStaticMarkup(<Carregando />)
  expect(html).toContain(titulo)
  expect(html).toContain('aria-busy="true"')
  expect(html).toContain('role="status"')
  expect(html).toContain('Carregando')
  expect(html).toContain('data-slot="skeleton"')
})
