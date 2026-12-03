// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ShellCrm } from './shell'

// Spec 2026-12-02-retorno-de-toque, item 4: no celular o menu fica aberto com o
// item girando e só fecha quando a tela nova chega. O Link e o useLinkStatus
// são simulados porque o jsdom não tem o roteador do App Router.
// O pendente é por instância de link, como no Next: só o link tocado fica
// pendente, e só se o clique não foi barrado (link.js: `if (e.defaultPrevented)`).
// A lateral e o menu do celular têm cópias do mesmo href; só a tocada gira. O
// Link simulado cancela a navegação do jsdom depois de chamar o onClick do shell.
const estado = vi.hoisted(() => ({ caminho: '/meu-dia', pendente: null as string | null }))
vi.mock('next/navigation', () => ({ usePathname: () => estado.caminho, useSearchParams: () => new URLSearchParams() }))
vi.mock('next/link', async () => {
  const { createContext, useContext, useId } = await import('react')
  const Instancia = createContext('')
  function LinkSimulado({ prefetch, scroll, replace, onNavigate, onClick, ...props }: ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean; replace?: boolean; onNavigate?: unknown }) {
    void prefetch; void scroll; void replace; void onNavigate
    const id = useId()
    return <Instancia.Provider value={id}><a {...props} data-instancia={id} onClick={evento => {
      onClick?.(evento)
      if (!evento.defaultPrevented) estado.pendente = id
      evento.preventDefault()
    }} /></Instancia.Provider>
  }
  function useLinkStatus() { return { pending: estado.pendente === useContext(Instancia) } }
  return { default: LinkSimulado, useLinkStatus }
})

let host: HTMLDivElement
let root: Root
const esperar = () => act(async () => new Promise(resolve => setTimeout(resolve, 25)))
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
  estado.pendente = null
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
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
  await tocarNoMenu('/fila')
  await montar()
  expect(dialogo()).not.toBeNull()
  estado.pendente = null
  await montar()
  await esperar()
  expect(dialogo()).toBeNull()
})

test('fechar pelo Escape durante a navegação não faz o menu fechar sozinho ao reabrir', async () => {
  await montar()
  await abrirMenu()
  await tocarNoMenu('/fila')
  await montar()
  await act(async () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  await esperar()
  expect(dialogo()).toBeNull()
  estado.pendente = null
  await montar()
  await esperar()
  await abrirMenu()
  await esperar()
  expect(dialogo()).not.toBeNull()
})

test('trocar de destino no meio da navegação mantém o menu aberto girando no novo item', async () => {
  await montar()
  await abrirMenu()
  await tocarNoMenu('/fila')
  await montar()
  await tocarNoMenu('/funil')
  await montar()
  await esperar()
  expect(dialogo()).not.toBeNull()
  expect(dialogo()!.querySelector('a[href="/funil"] [data-pendente="true"]')).not.toBeNull()
})

test('clique barrado por outro código, como o aviso de alterações não salvas, fecha o menu', async () => {
  const barrar = (evento: Event) => { if ((evento.target as Element).closest('a[href="/fila"]')) evento.preventDefault() }
  document.addEventListener('click', barrar, true)
  try {
    await montar()
    await abrirMenu()
    await tocarNoMenu('/fila')
    expect(dialogo()).toBeNull()
  } finally {
    document.removeEventListener('click', barrar, true)
  }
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
