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

// Fatia 2: riscados, situação por número, "usar" e marcação.
const botao = (texto: string) => [...host.querySelectorAll('button')].find(b => b.textContent === texto)
const RISCADO = { numero: '1144445555', motivo: 'nao_existe' as const, por: 'Ana', em: '2026-12-09T15:00:00.000Z' }

test('Ligar e WhatsApp avisam qual número foi usado, sem impedir o link', async () => {
  const aoUsar = vi.fn()
  await montar({ telefones: ['11987651201'], variante: 'completa', aoUsar })
  let cancelado: boolean | null = null
  // Depois do React (a raiz fica no host): registra se o componente cancelou o link e impede o jsdom de navegar.
  document.addEventListener('click', e => { cancelado = e.defaultPrevented; e.preventDefault() }, { once: true })
  await act(async () => host.querySelector<HTMLAnchorElement>('a[href="tel:+5511987651201"]')!.click())
  expect(aoUsar).toHaveBeenLastCalledWith('11987651201', 'ligacao')
  expect(cancelado).toBe(false)
  document.addEventListener('click', e => e.preventDefault(), { once: true })
  await act(async () => host.querySelector<HTMLAnchorElement>('a[href="https://wa.me/5511987651201"]')!.click())
  expect(aoUsar).toHaveBeenLastCalledWith('11987651201', 'whatsapp')
})

test('completa mostra a situação de cada número', async () => {
  await montar({
    telefones: ['11987651201', '11977776666', '1133334444'], variante: 'completa',
    tentativasPorNumero: {
      '11987651201': { semResposta: 3, ultimaEm: '2026-12-09', falouEm: null },
      '11977776666': { semResposta: 0, ultimaEm: null, falouEm: '2026-12-08' },
    },
  })
  const linhas = [...host.querySelectorAll('li')].map(l => l.textContent)
  expect(linhas[0]).toContain('3× sem resposta · última 09/12')
  expect(linhas[1]).toContain('falou em 08/12')
  expect(linhas[2]).not.toMatch(/sem resposta|falou em/)
})

test('riscados vêm por último, riscados, sem Ligar, com motivo, autor e Desfazer', async () => {
  const desmarcar = vi.fn().mockResolvedValue(true)
  await montar({ telefones: ['11987651201'], riscados: [RISCADO], variante: 'completa', marcacao: { marcar: vi.fn(), desmarcar } })
  const linhas = [...host.querySelectorAll('li')]
  expect(linhas).toHaveLength(2)
  expect(linhas[1].querySelector('s')?.textContent).toBe('(11) 4444-5555')
  expect(linhas[1].textContent).toContain('Não existe · Ana · 09/12')
  expect(linhas[1].querySelector('a')).toBeNull()
  expect(linhas[1].textContent).not.toContain('Copiar')
  await act(async () => linhas[1].querySelector<HTMLButtonElement>('button')!.click())
  expect(desmarcar).toHaveBeenCalledWith('1144445555')
})

test('riscado sem autor aparece como sistema', async () => {
  await montar({ telefones: [], riscados: [{ ...RISCADO, por: null, motivo: 'outra_empresa' }], variante: 'completa' })
  expect(host.textContent).toContain('Sem telefone cadastrado')
  expect(host.textContent).toContain('É de outra empresa · sistema · 09/12')
})

test('Marcar número abre os motivos na linha e Não existe chama marcar', async () => {
  let responder: (ok: boolean) => void = () => {}
  const marcar = vi.fn(() => new Promise<boolean>(r => { responder = r }))
  await montar({ telefones: ['11987651201', '11977776666'], variante: 'completa', marcacao: { marcar, desmarcar: vi.fn() } })
  const linha = host.querySelectorAll('li')[1]
  await act(async () => linha.querySelector<HTMLButtonElement>('button[aria-label="Marcar número (11) 97777-6666"]')!.click())
  expect([...linha.querySelectorAll('button')].map(b => b.textContent)).toEqual(expect.arrayContaining(['Não existe', 'É de outra empresa', 'Cancelar']))
  await act(async () => [...linha.querySelectorAll('button')].find(b => b.textContent === 'Não existe')!.click())
  expect(marcar).toHaveBeenCalledWith('11977776666', 'nao_existe')
  // Ocupados: os botões da marcação. Ligar e WhatsApp continuam úteis enquanto espera.
  expect([...linha.querySelectorAll('[role=group] button')].every(b => (b as HTMLButtonElement).disabled)).toBe(true)
  await act(async () => responder(false))
  expect(status().textContent).toBe('Não foi possível marcar o número. Tente novamente.')
})

test('Cancelar fecha os motivos sem marcar', async () => {
  const marcar = vi.fn()
  await montar({ telefones: ['11987651201'], variante: 'completa', marcacao: { marcar, desmarcar: vi.fn() } })
  await act(async () => botao('Marcar número')!.click())
  await act(async () => botao('Cancelar')!.click())
  expect(botao('Não existe')).toBeUndefined()
  expect(marcar).not.toHaveBeenCalled()
})

test('sem marcacao não há botão de marcar nem Desfazer', async () => {
  await montar({ telefones: ['11987651201'], riscados: [RISCADO], variante: 'completa' })
  expect(botao('Marcar número')).toBeUndefined()
  expect(botao('Desfazer')).toBeUndefined()
})

test('compacta ignora riscados, situação e marcação', async () => {
  await montar({
    telefones: ['11987651201'], riscados: [RISCADO], variante: 'compacta', marcacao: { marcar: vi.fn(), desmarcar: vi.fn() },
    tentativasPorNumero: { '11987651201': { semResposta: 2, ultimaEm: '2026-12-09', falouEm: null } },
  })
  expect(host.textContent).not.toContain('4444-5555')
  expect(host.textContent).not.toContain('sem resposta')
  expect(botao('Marcar número')).toBeUndefined()
})

test('a situação usa a data civil que o banco manda, sem voltar um dia', async () => {
  // ultimaEm e falouEm vêm como data de São Paulo (YYYY-MM-DD), não como instante.
  await montar({
    telefones: ['11987651201', '11977776666'], variante: 'completa',
    tentativasPorNumero: {
      '11987651201': { semResposta: 1, ultimaEm: '2026-12-10', falouEm: null },
      '11977776666': { semResposta: 0, ultimaEm: null, falouEm: '2026-12-01' },
    },
  })
  const linhas = [...host.querySelectorAll('li')].map(l => l.textContent)
  expect(linhas[0]).toContain('1× sem resposta · última 10/12')
  expect(linhas[1]).toContain('falou em 01/12')
})

// Botões com texto: o formato que o Meu dia usa (como era antes dos ícones).
test('botoes texto mostra Ligar, WhatsApp e Copiar escritos em cada número', async () => {
  await montar({ telefones: tres, variante: 'completa', botoes: 'texto' })
  const ligar = host.querySelector('a[href="tel:+551133334444"]')!
  expect(ligar.textContent).toBe('Ligar')
  expect(ligar.getAttribute('aria-label')).toBe('Ligar para (11) 3333-4444')
  expect(ligar.querySelector('svg')).toBeNull()
  const wa = host.querySelector('a[href="https://wa.me/5511988887777"]')!
  expect(wa.textContent).toBe('WhatsApp')
  expect(wa.getAttribute('aria-label')).toBe('WhatsApp para (11) 98888-7777')
  expect([...host.querySelectorAll('button')].filter(b => b.textContent === 'Copiar')).toHaveLength(3)
  expect(host.querySelector('button[aria-label="Copiar (11) 3333-4444"]')).not.toBeNull()
})

test('botoes texto na compacta mostra só o principal e "mais 2 números"', async () => {
  await montar({ telefones: tres, variante: 'compacta', botoes: 'texto' })
  expect(host.querySelectorAll('li')).toHaveLength(1)
  const mais = [...host.querySelectorAll('button')].find(b => b.textContent === 'mais 2 números')!
  await act(async () => mais.click())
  expect(host.querySelectorAll('li')).toHaveLength(3)
})

test('Copiar escreve o texto formatado e anuncia "Copiado" por 2 s', async () => {
  vi.useFakeTimers()
  const escrever = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText: escrever } })
  await montar({ telefones: ['1133334444'], variante: 'completa', botoes: 'texto' })
  expect(status().textContent).toBe('')
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Copiar (11) 3333-4444"]')!.click())
  expect(escrever).toHaveBeenCalledWith('(11) 3333-4444')
  expect(status().textContent).toBe('Copiado')
  await act(async () => { vi.advanceTimersByTime(2000) })
  expect(status().textContent).toBe('')
})

test('Copiar sem permissão mostra a alternativa manual', async () => {
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('negado')) } })
  await montar({ telefones: ['1133334444'], variante: 'compacta', botoes: 'texto' })
  await act(async () => host.querySelector<HTMLButtonElement>('button[aria-label="Copiar (11) 3333-4444"]')!.click())
  expect(status().textContent).toBe('Não foi possível copiar. Selecione o número e copie manualmente.')
})
