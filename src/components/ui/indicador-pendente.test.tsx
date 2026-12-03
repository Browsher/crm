import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { IndicadorPendente } from './indicador-pendente'

test('parado não anuncia nada', () => {
  const html = renderToStaticMarkup(<IndicadorPendente pendente={false} />)
  expect(html).toContain('data-slot="indicador-pendente"')
  expect(html).toContain('data-pendente="false"')
  expect(html).toContain('aria-hidden="true"')
  expect(html).not.toContain('Carregando')
})

test('pendente marca o estado e anuncia Carregando ao leitor de tela', () => {
  const html = renderToStaticMarkup(<IndicadorPendente pendente />)
  expect(html).toContain('data-pendente="true"')
  expect(html).toContain('aria-hidden="true"')
  expect(html).toContain('<span class="sr-only">Carregando</span>')
})
