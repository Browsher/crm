// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { TelefonesEmpresa } from './telefones-empresa'

let root: ReturnType<typeof createRoot>
let host: HTMLDivElement
afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})
async function montar(props: Parameters<typeof TelefonesEmpresa>[0]) {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => root.render(<TelefonesEmpresa {...props} />))
}
const tres = ['1133334444', '11988887777', '1144445555']
const status = () => host.querySelector('[role=status]')!

test('completa mostra todos com Ligar, WhatsApp e Copiar, contato e selo', async () => {
  await montar({ telefones: tres, contatoNome: 'Maria', whatsappConfirmado: '11988887777', variante: 'completa' })
  expect(host.textContent).toContain('(11) 3333-4444')
  expect(host.textContent).toContain('(11) 98888-7777')
  expect(host.textContent).toContain('(11) 4444-5555')
  expect(host.querySelector('a[href="tel:+551133334444"]')?.getAttribute('aria-label')).toBe('Ligar para (11) 3333-4444')
  const wa = host.querySelector('a[href="https://wa.me/5511988887777"]')!
  expect(wa.getAttribute('target')).toBe('_blank')
  expect(wa.getAttribute('rel')).toBe('noopener noreferrer')
  expect(wa.getAttribute('aria-label')).toBe('WhatsApp para (11) 98888-7777')
  expect([...host.querySelectorAll('button')].filter(b => b.textContent === 'Copiar')).toHaveLength(3)
  expect(host.querySelector('button[aria-label="Copiar (11) 3333-4444"]')).not.toBeNull()
  expect(host.textContent).toContain('Contato: Maria')
  const selos = host.querySelectorAll('[aria-label="WhatsApp confirmado"]')
  expect(selos).toHaveLength(1)
  expect(selos[0].closest('li')?.textContent).toContain('(11) 98888-7777')
  expect(host.querySelectorAll('[role=status]')).toHaveLength(1)
})

test('compacta mostra o principal e "mais 2 números", que abre a lista no card', async () => {
  await montar({ telefones: tres, variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(1)
  const mais = [...host.querySelectorAll('button')].find(b => b.textContent === 'mais 2 números')!
  expect(mais.getAttribute('aria-expanded')).toBe('false')
  const alvo = mais.getAttribute('aria-controls')!
  await act(async () => mais.click())
  expect(host.querySelectorAll('li')).toHaveLength(3)
  expect(mais.getAttribute('aria-expanded')).toBe('true')
  expect(document.getElementById(alvo)?.querySelectorAll('li')).toHaveLength(3)
})

test('compacta com dois números diz "mais 1 número"', async () => {
  await montar({ telefones: tres.slice(0, 2), variante: 'compacta' })
  expect([...host.querySelectorAll('button')].some(b => b.textContent === 'mais 1 número')).toBe(true)
})

test('lista vazia ou só inválidos mostra "Sem telefone cadastrado"', async () => {
  await montar({ telefones: ['123', 'abc'], variante: 'completa' })
  expect(host.textContent).toContain('Sem telefone cadastrado')
  expect(host.querySelectorAll('a')).toHaveLength(0)
  await act(async () => root.render(<TelefonesEmpresa telefones={[]} variante="compacta" />))
  expect(host.textContent).toContain('Sem telefone cadastrado')
})

test('sem número válido, o contato aparece acima de "Sem telefone cadastrado"', async () => {
  await montar({ telefones: ['123'], contatoNome: 'Maria', variante: 'compacta' })
  const textos = [...host.querySelectorAll('p')].map(p => p.textContent)
  expect(textos).toEqual(['Contato: Maria', 'Sem telefone cadastrado'])
  await act(async () => root.render(<TelefonesEmpresa telefones={[]} contatoNome={null} variante="completa" />))
  expect(host.textContent).toBe('Sem telefone cadastrado')
})

test('o selo ✓WA é uma imagem com o nome acessível "WhatsApp confirmado"', async () => {
  await montar({ telefones: tres, whatsappConfirmado: '11988887777', variante: 'completa' })
  const selo = host.querySelector('[aria-label="WhatsApp confirmado"]')!
  expect(selo.getAttribute('role')).toBe('img')
  expect(selo.textContent).toBe('✓WA')
})

test('Copiar escreve o texto formatado e anuncia "Copiado" por 2 s', async () => {
  vi.useFakeTimers()
  const escrever = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText: escrever } })
  await montar({ telefones: ['1133334444'], variante: 'completa' })
  expect(status().textContent).toBe('')
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Copiar (11) 3333-4444"]')!.click())
  expect(escrever).toHaveBeenCalledWith('(11) 3333-4444')
  expect(status().textContent).toBe('Copiado')
  await act(async () => { vi.advanceTimersByTime(2000) })
  expect(status().textContent).toBe('')
})

test('Copiar sem permissão mostra a alternativa manual', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('negado')) } })
  await montar({ telefones: ['1133334444'], variante: 'completa' })
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Copiar (11) 3333-4444"]')!.click())
  expect(status().textContent).toBe('Não foi possível copiar. Selecione o número e copie manualmente.')
})

test('mesmo número com máscaras diferentes aparece uma vez, e todas as ações usam o tamanho de 44 px', async () => {
  await montar({ telefones: ['1133334444', '(11) 3333-4444', '+55 11 3333-4444', '11988887777', '1144445555'], variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(1)
  expect([...host.querySelectorAll('button')].some(b => b.textContent === 'mais 2 números')).toBe(true)
  for (const el of host.querySelectorAll('a, button')) expect(el.getAttribute('data-size')).toBe('lg')
})
