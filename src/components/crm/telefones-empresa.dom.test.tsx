// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test } from 'vitest'
import { TelefonesEmpresa } from './telefones-empresa'

let root: ReturnType<typeof createRoot>
let host: HTMLDivElement
afterEach(async () => {
  if (root) await act(async () => root.unmount())
  host?.remove()
})
async function montar(props: Parameters<typeof TelefonesEmpresa>[0]) {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => root.render(<TelefonesEmpresa {...props} />))
}
const tres = ['1133334444', '11988887777', '1144445555']

test('completa mostra todos com ícones de Ligar e WhatsApp, contato e selo, sem Copiar', async () => {
  await montar({ telefones: tres, contatoNome: 'Maria', whatsappConfirmado: '11988887777', variante: 'completa' })
  expect(host.textContent).toContain('(11) 3333-4444')
  expect(host.textContent).toContain('(11) 98888-7777')
  expect(host.textContent).toContain('(11) 4444-5555')
  const ligar = host.querySelector('a[href="tel:+551133334444"]')!
  expect(ligar.getAttribute('aria-label')).toBe('Ligar para (11) 3333-4444')
  expect(ligar.getAttribute('title')).toBe('Ligar')
  expect(ligar.textContent).toBe('')
  expect(ligar.querySelector('svg')).not.toBeNull()
  const wa = host.querySelector('a[href="https://wa.me/5511988887777"]')!
  expect(wa.getAttribute('target')).toBe('_blank')
  expect(wa.getAttribute('rel')).toBe('noopener noreferrer')
  expect(wa.getAttribute('aria-label')).toBe('WhatsApp para (11) 98888-7777')
  expect(wa.getAttribute('title')).toBe('WhatsApp')
  expect(wa.textContent).toBe('')
  expect(wa.querySelector('svg')).not.toBeNull()
  expect(host.querySelectorAll('button')).toHaveLength(0)
  expect(host.textContent).not.toContain('Copiar')
  expect(host.textContent).toContain('Contato: Maria')
  const selos = host.querySelectorAll('[aria-label="WhatsApp confirmado"]')
  expect(selos).toHaveLength(1)
  expect(selos[0].closest('li')?.textContent).toContain('(11) 98888-7777')
})

test('compacta com dois números mostra os dois, sem botão de abrir', async () => {
  await montar({ telefones: tres.slice(0, 2), variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(2)
  expect(host.querySelectorAll('button')).toHaveLength(0)
})

test('compacta com três mostra dois e "mais 1 número", que abre a lista no card', async () => {
  await montar({ telefones: tres, variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(2)
  const mais = [...host.querySelectorAll('button')].find(b => b.textContent === 'mais 1 número')!
  expect(mais.getAttribute('aria-expanded')).toBe('false')
  const alvo = mais.getAttribute('aria-controls')!
  await act(async () => mais.click())
  expect(host.querySelectorAll('li')).toHaveLength(3)
  expect(mais.getAttribute('aria-expanded')).toBe('true')
  expect(document.getElementById(alvo)?.querySelectorAll('li')).toHaveLength(3)
})

test('dois números iguais aparecem uma vez só', async () => {
  await montar({ telefones: ['11988887777', '(11) 98888-7777'], variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(1)
  expect(host.querySelectorAll('button')).toHaveLength(0)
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

test('mesmo número com máscaras diferentes aparece uma vez, e todas as ações usam o tamanho de 44 px', async () => {
  await montar({ telefones: ['1133334444', '(11) 3333-4444', '+55 11 3333-4444', '11988887777', '1144445555'], variante: 'compacta' })
  expect(host.querySelectorAll('li')).toHaveLength(2)
  expect([...host.querySelectorAll('button')].some(b => b.textContent === 'mais 1 número')).toBe(true)
  for (const el of host.querySelectorAll('a, button')) expect(el.getAttribute('data-size')).toBe('lg')
})
