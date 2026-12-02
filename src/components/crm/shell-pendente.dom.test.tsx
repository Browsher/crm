// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ShellCrm } from './shell'

// Spec 2026-12-02-retorno-de-toque, item 4: no celular o menu fica aberto com o
// item girando e só fecha quando a tela nova chega. O Link e o useLinkStatus
// são simulados porque o jsdom não tem o roteador do App Router.
const estado = vi.hoisted(() => ({ caminho: '/meu-dia', pendente: false }))
vi.mock('next/navigation', () => ({ usePathname: () => estado.caminho, useSearchParams: () => new URLSearchParams() }))
vi.mock('next/link', () => ({
  default: ({ prefetch, scroll, replace, onNavigate, ...props }: ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean; replace?: boolean; onNavigate?: unknown }) => {
    void prefetch; void scroll; void replace; void onNavigate
    return <a {...props} />
  },
  useLinkStatus: () => ({ pending: estado.pendente }),
}))

let host: HTMLDivElement
let root: Root
const semNavegar = (evento: Event) => { if ((evento.target as Element).closest('a')) evento.preventDefault() }
const montar = () => act(async () => root.render(<ShellCrm nome="Bia" papel="vendedor" area="meu-dia">Conteúdo</ShellCrm>))
const dialogo = () => document.querySelector('[role=dialog]')
async function abrirMenu() {
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Menu do CRM"]')!.click())
  expect(dialogo()).not.toBeNull()
}
async function tocarNoMenu(href: string) {
  await act(async () => dialogo()!.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!.click())
  await act(async () => new Promise(resolve => setTimeout(resolve, 25)))
}

beforeEach(() => {
  estado.caminho = '/meu-dia'
  estado.pendente = false
  document.addEventListener('click', semNavegar, true)
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  document.removeEventListener('click', semNavegar, true)
})

test('toque em outra área não fecha o menu', async () => {
  await montar()
  await abrirMenu()
  await tocarNoMenu('/fila')
  expect(dialogo()).not.toBeNull()
})

test('toque no item do endereço atual fecha na hora', async () => {
  estado.caminho = '/fila'
  await montar()
  await abrirMenu()
  await tocarNoMenu('/fila')
  expect(dialogo()).toBeNull()
})

test('área marcada mas em outra tela não fecha, porque volta ao hub', async () => {
  estado.caminho = '/fila/google'
  await montar()
  await abrirMenu()
  await tocarNoMenu('/fila')
  expect(dialogo()).not.toBeNull()
})

test('fim da navegação fecha o menu mesmo sem trocar de endereço', async () => {
  await montar()
  await abrirMenu()
  estado.pendente = true
  await montar()
  expect(dialogo()).not.toBeNull()
  estado.pendente = false
  await montar()
  await act(async () => new Promise(resolve => setTimeout(resolve, 25)))
  expect(dialogo()).toBeNull()
})

test('troca de endereço fecha o menu', async () => {
  await montar()
  await abrirMenu()
  estado.caminho = '/fila'
  await montar()
  await act(async () => new Promise(resolve => setTimeout(resolve, 25)))
  expect(dialogo()).toBeNull()
})

test('marca, itens e Trocar senha têm indicador na lateral e no menu do celular', async () => {
  await montar()
  const lateral = host.querySelector('aside')!
  for (const href of ['/', '/meu-dia', '/fila', '/funil', '/carteira', '/trocar-senha']) {
    expect(lateral.querySelector(`a[href="${href}"] [data-slot="indicador-pendente"]`), href).not.toBeNull()
  }
  await abrirMenu()
  for (const href of ['/', '/fila', '/trocar-senha']) {
    expect(dialogo()!.querySelector(`a[href="${href}"] [data-slot="indicador-pendente"]`), href).not.toBeNull()
  }
})
