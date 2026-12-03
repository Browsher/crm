// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { BotaoLink } from './botao-link'
import { RegiaoPendente } from './regiao-pendente'

// O Link real precisa do roteador do App Router, que o jsdom não tem. O
// pendente vem do useLinkStatus, simulado aqui; que um clique barrado não deixa
// o Link navegar (e então não fica pendente) está conferido no próprio Next:
// node_modules/next/dist/client/app-dir/link.js, `if (e.defaultPrevented)`.
const estado = vi.hoisted(() => ({ pendente: false }))
vi.mock('next/link', () => ({
  default: ({ prefetch, scroll, replace, onNavigate, ...props }: ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean; replace?: boolean; onNavigate?: unknown }) => {
    void prefetch; void scroll; void replace; void onNavigate
    return <a {...props} />
  },
  useLinkStatus: () => ({ pending: estado.pendente }),
}))

let host: HTMLDivElement
let root: Root
beforeEach(() => {
  estado.pendente = false
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
})

test('renderiza o link com a aparência do botão e o indicador dentro', async () => {
  await act(async () => root.render(<BotaoLink href="/fila/google" variant="outline">Planejar buscas</BotaoLink>))
  const link = host.querySelector<HTMLAnchorElement>('a[href="/fila/google"]')!
  expect(link.dataset.slot).toBe('button')
  expect(link.dataset.variant).toBe('outline')
  expect(link.textContent).toContain('Planejar buscas')
  expect(link.querySelector('[data-slot="indicador-pendente"]')?.getAttribute('data-pendente')).toBe('false')
})

test('enquanto navega, o indicador fica pendente e anuncia Carregando', async () => {
  estado.pendente = true
  await act(async () => root.render(<BotaoLink href="/fila/buscar?fonte=banco">Buscar novas empresas</BotaoLink>))
  const link = host.querySelector('a')!
  expect(link.querySelector('[data-slot="indicador-pendente"]')?.getAttribute('data-pendente')).toBe('true')
  expect(link.textContent).toContain('Carregando')
})

test('a região esmaece enquanto um link dentro dela espera e volta ao terminar', async () => {
  const montar = () => root.render(<RegiaoPendente><BotaoLink href="/fila/google?semana=2026-11-30">Próxima semana</BotaoLink><p>Lista</p></RegiaoPendente>)
  await act(async () => montar())
  const regiao = host.querySelector('[data-regiao-pendente]')!
  expect(regiao.getAttribute('aria-busy')).toBe('false')
  estado.pendente = true
  await act(async () => montar())
  expect(regiao.getAttribute('aria-busy')).toBe('true')
  estado.pendente = false
  await act(async () => montar())
  expect(regiao.getAttribute('aria-busy')).toBe('false')
})

test('link que some enquanto pendente não deixa a região presa esmaecida', async () => {
  estado.pendente = true
  await act(async () => root.render(<RegiaoPendente><BotaoLink href="/fila/localizar?pagina=3">Próxima página</BotaoLink></RegiaoPendente>))
  expect(host.querySelector('[data-regiao-pendente]')?.getAttribute('aria-busy')).toBe('true')
  await act(async () => root.render(<RegiaoPendente><p>Última página</p></RegiaoPendente>))
  expect(host.querySelector('[data-regiao-pendente]')?.getAttribute('aria-busy')).toBe('false')
})

test('a região pode ser section, para manter o ponto de referência da lista', async () => {
  await act(async () => root.render(<RegiaoPendente as="section" aria-labelledby="titulo"><h2 id="titulo">Empresas</h2></RegiaoPendente>))
  expect(host.querySelector('section[aria-labelledby="titulo"][data-regiao-pendente]')).not.toBeNull()
})

test('a região soma um pendente de fora, como a transição do Localizar', async () => {
  await act(async () => root.render(<RegiaoPendente pendente><p>Lista</p></RegiaoPendente>))
  expect(host.querySelector('[data-regiao-pendente]')?.getAttribute('aria-busy')).toBe('true')
})
