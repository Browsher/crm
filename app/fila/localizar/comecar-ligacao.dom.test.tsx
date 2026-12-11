// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'

const m = vi.hoisted(() => ({ pagina: vi.fn() }))
vi.mock('../ligacao/acoes', () => ({ lerPaginaLigacaoAcao: m.pagina }))
vi.mock('next/link', () => ({
  default: ({ prefetch, scroll, replace, onNavigate, ...props }: ComponentProps<'a'> & { prefetch?: boolean; scroll?: boolean; replace?: boolean; onNavigate?: unknown }) => {
    void prefetch; void scroll; void replace; void onNavigate
    return <a {...props} />
  },
  useLinkStatus: () => ({ pending: false }),
}))
import { ComecarLigacao } from './comecar-ligacao'

const NICHOS = ['Restaurantes', 'Armarinhos']
const BAIRROS = ['Savassi', 'Centro']
let host: HTMLDivElement, root: ReturnType<typeof createRoot>

function respondeTotal(total: number) {
  m.pagina.mockImplementation(async () => ({ ok: true, empresas: [], total }))
}
async function montar(filtros: FiltrosPessoais) {
  await act(async () => root.render(<ComecarLigacao filtros={filtros} nichos={NICHOS} bairros={BAIRROS} />))
}
const botao = (texto: string) => [...document.body.querySelectorAll('button, a')].find(b => b.textContent === texto) as HTMLElement | undefined
async function abrir() {
  await act(async () => botao('Modo ligação')!.click())
}
function href(): URL {
  const a = [...document.body.querySelectorAll('a')].find(l => /^Começar \d+ ligaç(ão|ões)$/.test(l.textContent ?? ''))
  return new URL(a!.getAttribute('href')!, 'http://localhost')
}
async function trocar(select: HTMLSelectElement, valor: string) {
  await act(async () => {
    select.value = valor
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

beforeEach(() => {
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
  document.body.innerHTML = ''
  m.pagina.mockReset()
})

test('abre com os filtros da Localizar e o total de A contatar', async () => {
  respondeTotal(29)
  await montar({ nicho: 'Restaurantes', endereco: 'Savassi', origem: 'google' })
  await abrir()
  expect(document.body.textContent).toContain('Começar modo ligação')
  expect(m.pagina).toHaveBeenCalledWith({ origem: 'google', nicho: 'Restaurantes', endereco: 'Savassi' }, 1)
  expect(document.body.textContent).toContain('29 empresas para ligar, as mais recentes primeiro.')
  const link = botao('Começar 29 ligações')!
  expect(link.tagName).toBe('A')
  const url = href()
  expect(url.pathname).toBe('/fila/ligacao')
  expect(url.searchParams.get('nicho')).toBe('Restaurantes')
  expect(url.searchParams.get('endereco')).toBe('Savassi')
  expect(url.searchParams.get('origem')).toBe('google')
  expect(url.searchParams.get('semTelefone')).toBe('pular')
  expect((document.body.querySelector('select[name=nicho]') as HTMLSelectElement).value).toBe('Restaurantes')
  expect((document.body.querySelector('select[name=endereco]') as HTMLSelectElement).value).toBe('Savassi')
  expect((document.body.querySelector('select[name=origem]') as HTMLSelectElement).value).toBe('google')
})

test('mostra os outros filtros e Limpar estes filtros os tira da URL', async () => {
  respondeTotal(5)
  await montar({ porte: 'ME', cidade: 'Belo Horizonte' })
  await abrir()
  expect(document.body.textContent).toContain('Também filtrando por:')
  expect(document.body.textContent).toContain('Porte')
  expect(document.body.textContent).toContain('Cidade')
  expect(href().searchParams.get('porte')).toBe('ME')
  await act(async () => botao('Limpar estes filtros')!.click())
  expect(document.body.textContent).not.toContain('Também filtrando por:')
  expect(href().searchParams.get('porte')).toBeNull()
  expect(href().searchParams.get('cidade')).toBeNull()
  expect(m.pagina).toHaveBeenLastCalledWith({}, 1)
})

test('sem outros filtros, não mostra o bloco Também filtrando por', async () => {
  respondeTotal(5)
  await montar({ nicho: 'Restaurantes' })
  await abrir()
  expect(document.body.textContent).not.toContain('Também filtrando por:')
})

test('com zero empresas o botão fica desativado', async () => {
  respondeTotal(0)
  await montar({ nicho: 'Armarinhos' })
  await abrir()
  expect(document.body.textContent).toContain('Nenhuma empresa a contatar com esses filtros')
  expect(document.body.querySelector('a[href^="/fila/ligacao"]')).toBeNull()
  expect((botao('Começar 0 ligações') as HTMLButtonElement).disabled).toBe(true)
})

test('desmarcar Pular empresas sem telefone muda a URL para semTelefone=incluir', async () => {
  respondeTotal(12)
  await montar({ nicho: 'Restaurantes' })
  await abrir()
  const caixa = document.body.querySelector<HTMLInputElement>('input[type=checkbox]')!
  expect(caixa.checked).toBe(true)
  expect(document.body.textContent).toContain('Pular empresas sem telefone')
  await act(async () => caixa.click())
  expect(href().searchParams.get('semTelefone')).toBe('incluir')
})

test('mudar nicho consulta de novo e zera o bairro', async () => {
  respondeTotal(7)
  await montar({ nicho: 'Restaurantes', endereco: 'Savassi' })
  await abrir()
  await trocar(document.body.querySelector('select[name=nicho]')!, 'Armarinhos')
  expect(m.pagina).toHaveBeenLastCalledWith({ nicho: 'Armarinhos' }, 1)
  expect(href().searchParams.get('endereco')).toBeNull()
})

test('falha de rede mostra erro e mantém o botão desativado', async () => {
  m.pagina.mockRejectedValue(new Error('rede'))
  await montar({ nicho: 'Restaurantes' })
  await abrir()
  expect(document.body.querySelector('[role=alert]')?.textContent).toContain('Não foi possível contar as empresas')
  expect(document.body.querySelector('a[href^="/fila/ligacao"]')).toBeNull()
  expect((botao('Começar ligações') as HTMLButtonElement).disabled).toBe(true)
})

test('resposta lenta de uma consulta antiga não sobrescreve a mais nova', async () => {
  const pendentes: Array<(v: unknown) => void> = []
  m.pagina.mockImplementation(() => new Promise(r => { pendentes.push(r) }))
  await montar({})
  await abrir()
  await trocar(document.body.querySelector('select[name=nicho]')!, 'Armarinhos')
  expect(pendentes).toHaveLength(2)
  await act(async () => pendentes[1]({ ok: true, empresas: [], total: 3 }))
  await act(async () => pendentes[0]({ ok: true, empresas: [], total: 99 }))
  expect(document.body.textContent).toContain('3 empresas para ligar')
  expect(document.body.textContent).not.toContain('99')
})

test('com uma empresa só, o texto e o botão ficam no singular', async () => {
  respondeTotal(1)
  await montar({ nicho: 'Restaurantes' })
  await abrir()
  expect(document.body.textContent).toContain('1 empresa para ligar, as mais recentes primeiro.')
  expect(document.body.textContent).not.toContain('1 empresas')
  expect(botao('Começar 1 ligação')!.tagName).toBe('A')
  expect(href().pathname).toBe('/fila/ligacao')
})

test('Também filtrando por mostra os filtros como a Localizar, sem códigos', async () => {
  respondeTotal(5)
  await montar({ porte: 'ME', aberturaDe: '2015-03-02', aberturaAte: '2020-12-31', uf: 'MG' })
  await abrir()
  const itens = [...document.body.querySelectorAll('li')].map(li => li.textContent)
  expect(itens).toContain('Porte: Microempresa (ME)')
  expect(itens).toContain('Abertura a partir de: 02/03/2015')
  expect(itens).toContain('Abertura até: 31/12/2020')
  expect(itens).toContain('Estado: MG')
  await act(async () => root.unmount())
  root = createRoot(host)
  await montar({ porte: 'sem' })
  await abrir()
  expect([...document.body.querySelectorAll('li')].map(li => li.textContent)).toContain('Porte: Sem informação')
})
