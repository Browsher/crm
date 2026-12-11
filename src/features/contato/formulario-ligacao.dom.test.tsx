// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { FormularioContato } from './formulario'
import { dataDoAtalho } from '@/src/lib/modo-ligacao'
const gravar = vi.hoisted(() => vi.fn())
vi.mock('./acao', () => ({ registrarContatoAcao: gravar, prepararContatoAcao: vi.fn(() => new Promise(() => {})) }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }))
Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
let host: HTMLDivElement, root: ReturnType<typeof createRoot>
beforeEach(() => { sessionStorage.clear(); gravar.mockReset(); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.useRealTimers() })

const ligacao = () => <FormularioContato empresaId="p" versao={3} fase="inicial" visual="ligacao" rotuloSalvar="Registrar e próxima" />
const radios = () => [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')]
const marcado = () => radios().find(r => r.checked)?.value
const registrar = () => [...host.querySelectorAll<HTMLButtonElement>('button[type=submit]')].find(b => b.textContent === 'Registrar e próxima')!
const botao = (texto: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === texto)!
const dica = (b: HTMLButtonElement) => { const id = b.getAttribute('aria-describedby'); return id ? document.getElementById(id)?.textContent : undefined }
const campoRetorno = () => [...host.querySelectorAll('label')].find(l => l.textContent?.startsWith('O que fazer no retorno'))?.querySelector('input') ?? null
const dataEscolhida = () => host.querySelector<HTMLInputElement>('input[type=date]')
async function tecla(alvo: EventTarget, key: string) {
  await act(async () => { alvo.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
}
async function preencher(campo: HTMLInputElement, valor: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, valor)
    campo.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
async function clicar(el: HTMLElement) { await act(async () => el.click()) }

test('mostra só os quatro resultados, como escolha única', async () => {
  await act(async () => root.render(ligacao()))
  const fieldset = host.querySelector('fieldset')!
  expect(fieldset.querySelector('legend > span')!.textContent).toBe('Como foi?')
  expect(radios().map(r => r.value)).toEqual(['nao_atendeu', 'retornar_depois', 'sem_interesse', 'interessado'])
  expect(new Set(radios().map(r => r.name)).size).toBe(1)
  expect(radios().every(r => r.closest('label'))).toBe(true)
  const rotulos = radios().map(r => r.closest('label')!.textContent)
  expect(rotulos[0]).toContain('Não atendeu'); expect(rotulos[0]).toContain('Liguei, não falei com ninguém')
  expect(rotulos[1]).toContain('Pediu para ligar depois'); expect(rotulos[1]).toContain('Falei, ligar em outro momento')
  expect(rotulos[2]).toContain('Sem interesse'); expect(rotulos[2]).toContain('Falei, não tem interesse')
  expect(rotulos[3]).toContain('Tem interesse'); expect(rotulos[3]).toContain('Falei, quer conversar')
  expect(host.textContent).not.toContain('Não liguei')
  expect(host.textContent).not.toContain('Combinamos')
  expect(host.textContent).not.toContain('O que aconteceu na ligação')
  expect(host.textContent).not.toContain('Próximo passo')
  expect(host.querySelector('textarea')).toBeNull()
  expect(botao('Adicionar nota')).toBeTruthy()
})

test('Registrar e próxima nasce desativado com Escolha o que aconteceu', async () => {
  await act(async () => root.render(ligacao()))
  expect(marcado()).toBeUndefined()
  expect(registrar().disabled).toBe(true)
  expect(dica(registrar())).toBe('Escolha o que aconteceu')
  await clicar(radios()[0])
  expect(registrar().disabled).toBe(false)
  expect(host.textContent).not.toContain('Escolha o que aconteceu')
})

test('tecla 2 escolhe Pediu para ligar depois e preenche Ligar de novo e amanhã', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T15:00:00Z'))
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '2')
  expect(marcado()).toBe('retornar_depois')
  expect(campoRetorno()!.value).toBe('Ligar de novo')
  expect(host.textContent).toContain('Quando?')
  expect(botao('Amanhã').getAttribute('aria-pressed')).toBe('true')
  expect(botao('Hoje, mais tarde').getAttribute('aria-pressed')).toBe('false')
  expect(botao('Escolher data')).toBeTruthy()
  expect(dataDoAtalho('amanha', new Date())).toBe('2026-12-11')
  const salvo = JSON.parse(sessionStorage.getItem('crm:contato:v1:p')!)
  expect(salvo.valor).toMatchObject({ tipo: 'retornar_depois', proximoPasso: 'Ligar de novo', proximoPassoData: dataDoAtalho('amanha', new Date()) })
  expect(registrar().disabled).toBe(false)
})

test('tecla com Ctrl ou fora de 1 a 4 não muda o resultado', async () => {
  await act(async () => root.render(ligacao()))
  await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '1', ctrlKey: true, bubbles: true })) })
  await tecla(document.body, '5')
  expect(marcado()).toBeUndefined()
})

test('tecla repetida por segurar não muda o resultado', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '1')
  await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: '3', repeat: true, bubbles: true })) })
  expect(marcado()).toBe('nao_atendeu')
})

test('tecla dentro do campo de nota não muda o resultado', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '1')
  expect(marcado()).toBe('nao_atendeu')
  await clicar(botao('Adicionar nota'))
  const nota = host.querySelector('textarea')!
  nota.focus()
  await tecla(nota, '3')
  expect(marcado()).toBe('nao_atendeu')
})

test('retorno sem data trava o envio', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '2')
  expect(registrar().disabled).toBe(false)
  await clicar(botao('Escolher data'))
  await preencher(dataEscolhida()!, '')
  expect(registrar().disabled).toBe(true)
  expect(dica(registrar())).toBe('Preencha quando e o que fazer no retorno.')
  await preencher(dataEscolhida()!, '2026-12-20')
  expect(registrar().disabled).toBe(false)
  await preencher(campoRetorno()!, '')
  expect(registrar().disabled).toBe(true)
})

test('Em 1 semana grava a data de daqui a 7 dias', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T15:00:00Z'))
  gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await act(async () => root.render(ligacao()))
  await clicar(radios()[1])
  await clicar(botao('Em 1 semana'))
  expect(botao('Em 1 semana').getAttribute('aria-pressed')).toBe('true')
  await clicar(registrar())
  expect(gravar).toHaveBeenCalledOnce()
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('tipo')).toBe('retornar_depois')
  expect(enviado.get('proximoPasso')).toBe('Ligar de novo')
  expect(enviado.get('proximoPassoData')).toBe('2026-12-17')
})

test('Tem interesse envia sem próximo passo', async () => {
  gravar.mockResolvedValue({ ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } })
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '4')
  expect(marcado()).toBe('interessado')
  expect(campoRetorno()!.value).toBe('')
  expect(host.textContent).toContain('Quando?')
  expect(registrar().disabled).toBe(false)
  await clicar(registrar())
  expect(gravar).toHaveBeenCalledOnce()
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('tipo')).toBe('interessado')
  expect(enviado.get('proximoPasso')).toBe('')
  expect(enviado.get('proximoPassoData')).toBe('')
})

test('Sem interesse depois do retorno não leva o próximo passo escondido', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '2')
  await tecla(document.body, '3')
  expect(marcado()).toBe('sem_interesse')
  expect(host.textContent).not.toContain('Quando?')
  expect(registrar().disabled).toBe(false)
  const salvo = JSON.parse(sessionStorage.getItem('crm:contato:v1:p')!)
  expect(salvo.valor).toMatchObject({ proximoPasso: '', proximoPassoData: '' })
})

const OK = { ok: true, erro: null, repetida: false, leituraDestino: { ok: true, destino: { tipo: 'permanecer' } } }
const semear = (valor: object) => sessionStorage.setItem('crm:contato:v1:p', JSON.stringify({ valor: { nota: '', proximoPasso: '', proximoPassoData: '', ...valor }, envio: null }))

test('rascunho com Não liguei vindo da Prospecção conta como sem resultado', async () => {
  semear({ tipo: 'nao_liguei' })
  await act(async () => root.render(ligacao()))
  expect(marcado()).toBeUndefined()
  expect(registrar().disabled).toBe(true)
  expect(dica(registrar())).toBe('Escolha o que aconteceu')
  await act(async () => host.querySelector('form')!.requestSubmit())
  expect(gravar).not.toHaveBeenCalled()
})

test('rascunho de Não atendeu com próximo passo não grava a agenda escondida', async () => {
  gravar.mockResolvedValue(OK)
  semear({ tipo: 'nao_atendeu', proximoPasso: 'Ligar de novo', proximoPassoData: '2026-12-20' })
  await act(async () => root.render(ligacao()))
  expect(marcado()).toBe('nao_atendeu')
  await clicar(registrar())
  expect(gravar).toHaveBeenCalledOnce()
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('tipo')).toBe('nao_atendeu')
  expect(enviado.get('proximoPasso')).toBe('')
  expect(enviado.get('proximoPassoData')).toBe('')
})

test('rascunho de Sem interesse com data não trava e não envia a data', async () => {
  gravar.mockResolvedValue(OK)
  semear({ tipo: 'sem_interesse', proximoPassoData: '2026-12-20' })
  await act(async () => root.render(ligacao()))
  expect(marcado()).toBe('sem_interesse')
  expect(registrar().disabled).toBe(false)
  await clicar(registrar())
  expect(gravar).toHaveBeenCalledOnce()
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('tipo')).toBe('sem_interesse')
  expect(enviado.get('proximoPasso')).toBe('')
  expect(enviado.get('proximoPassoData')).toBe('')
})

test('com o foco no resultado clicado, a tecla 3 escolhe Sem interesse', async () => {
  await act(async () => root.render(ligacao()))
  const primeiro = radios()[0]
  await clicar(primeiro)
  primeiro.focus()
  expect(document.activeElement).toBe(primeiro)
  await tecla(primeiro, '3')
  expect(marcado()).toBe('sem_interesse')
})

test('número digitado em O que fazer no retorno não muda o resultado', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '2')
  const campo = campoRetorno()!
  campo.focus()
  await tecla(campo, '1')
  expect(marcado()).toBe('retornar_depois')
})

test('sem visual ligacao o formulário continua com os rótulos de todos os resultados', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={3} fase="negociacao" rotuloSalvar="Registrar e próxima" />))
  expect(radios().map(r => r.closest('label')!.textContent)).toEqual([
    'Não liguei', 'Liguei, não falei com ninguém', 'Mandei mensagem no WhatsApp', 'Falei, pediu para ligar em outro momento',
    'Falei, não tem interesse', 'Falei, tem interesse', 'Falei, e ficou combinado o próximo passo',
  ])
  expect(host.textContent).toContain('O que aconteceu na ligação')
  expect(host.querySelector('textarea')).not.toBeNull()
  expect(host.querySelector('input[name=proximoPasso]')).not.toBeNull()
  await tecla(document.body, '2')
  expect(marcado()).toBeUndefined()
})

// Fatia 2 na variante ligação: quatro resultados e retorno só com data; número e canal viajam.
test('rascunho de Mandei mensagem vindo da Prospecção conta como sem resultado', async () => {
  semear({ tipo: 'mensagem_enviada', canal: 'whatsapp' })
  await act(async () => root.render(ligacao()))
  expect(marcado()).toBeUndefined()
  expect(registrar().disabled).toBe(true)
  expect(dica(registrar())).toBe('Escolha o que aconteceu')
})

test('rascunho com hora do retorno não envia a hora, que o modo não mostra', async () => {
  gravar.mockResolvedValue(OK)
  semear({ tipo: 'retornar_depois', proximoPasso: 'Ligar de novo', proximoPassoData: '2026-12-20', proximoPassoHora: '15:00' })
  await act(async () => root.render(ligacao()))
  expect(host.querySelector('input[type=time]')).toBeNull()
  await clicar(registrar())
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('proximoPassoData')).toBe('2026-12-20')
  expect(enviado.get('proximoPassoHora')).toBe('')
})

test('rascunho de Não atendeu com hora não envia a agenda escondida, mas envia número e canal', async () => {
  gravar.mockResolvedValue(OK)
  semear({ tipo: 'nao_atendeu', proximoPasso: 'x', proximoPassoData: '2026-12-20', proximoPassoHora: '15:00', telefone: '31988887777', canal: 'ligacao' })
  await act(async () => root.render(ligacao()))
  await clicar(registrar())
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('proximoPassoData')).toBe('')
  expect(enviado.get('proximoPassoHora')).toBe('')
  expect(enviado.get('telefone')).toBe('31988887777')
  expect(enviado.get('canal')).toBe('ligacao')
})

test('número tocado no modo preenche Número usado e viaja com Não atendeu', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T15:00:00Z'))
  gravar.mockResolvedValue(OK)
  const comNumero = (marca: number, canal: 'ligacao' | 'whatsapp') => <FormularioContato empresaId="p" versao={3} fase="inicial" visual="ligacao" rotuloSalvar="Registrar e próxima"
    telefones={['31988887777', '31933334444']} numeroEscolhido={{ telefone: '31933334444', canal, marca }} retornoCombinado={null} />
  await act(async () => root.render(comNumero(1, 'whatsapp')))
  const usado = [...host.querySelectorAll('label')].find(l => l.textContent?.startsWith('Número usado'))!
  expect(usado.querySelector('select')!.value).toBe('31933334444')
  expect(usado.textContent).toContain('WhatsApp')
  await clicar(radios()[0])
  expect(host.textContent).toContain('Sem data, volta no seu Meu dia em 14/12 para tentar de novo.')
  await clicar(registrar())
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('tipo')).toBe('nao_atendeu')
  expect(enviado.get('telefone')).toBe('31933334444')
  expect(enviado.get('canal')).toBe('whatsapp')
})

// Resultado escolhido com o retorno pela metade: o botão desativado diz o que falta.
test('Tem interesse só com o que fazer no retorno trava e explica o que falta', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '4')
  await preencher(campoRetorno()!, 'Mandar proposta')
  expect(registrar().disabled).toBe(true)
  expect(dica(registrar())).toBe('Preencha quando e o que fazer no retorno.')
  expect(host.textContent).not.toContain('Escolha o que aconteceu')
  const id = registrar().getAttribute('aria-describedby')!
  expect(document.getElementById(id)!.tagName).toBe('P')
})

test('Tem interesse com quando e o que fazer no retorno libera sem a explicação', async () => {
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '4')
  await preencher(campoRetorno()!, 'Mandar proposta')
  await clicar(botao('Amanhã'))
  expect(registrar().disabled).toBe(false)
  expect(registrar().hasAttribute('aria-describedby')).toBe(false)
  expect(host.textContent).not.toContain('Preencha quando e o que fazer no retorno.')
})

test('Pediu para ligar depois com Hoje, mais tarde grava a data de hoje', async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-10T15:00:00Z'))
  gravar.mockResolvedValue(OK)
  await act(async () => root.render(ligacao()))
  await tecla(document.body, '2')
  await clicar(botao('Hoje, mais tarde'))
  expect(botao('Hoje, mais tarde').getAttribute('aria-pressed')).toBe('true')
  await clicar(registrar())
  const enviado: FormData = gravar.mock.calls[0][1]
  expect(enviado.get('proximoPassoData')).toBe('2026-12-10')
})

test('sem visual ligacao, o retorno pela metade não ganha a explicação da variante', async () => {
  await act(async () => root.render(<FormularioContato empresaId="p" versao={3} fase="inicial" rotuloSalvar="Registrar" />))
  await clicar(radios().find(r => r.value === 'interessado')!)
  await preencher(host.querySelector<HTMLInputElement>('input[name=proximoPasso]')!, 'Mandar proposta')
  expect(host.textContent).not.toContain('Preencha quando e o que fazer no retorno.')
  const salvar = [...host.querySelectorAll<HTMLButtonElement>('button[type=submit]')].find(b => b.textContent === 'Registrar')!
  expect(salvar.disabled).toBe(false)
  expect(salvar.hasAttribute('aria-describedby')).toBe(false)
})

// A dica fica no fluxo, na linha do Como foi?: não cobre o erro que aparece no topo do formulário.
test('a dica das teclas fica na linha do Como foi?, fora do celular', async () => {
  await act(async () => root.render(ligacao()))
  const legenda = host.querySelector('fieldset > legend')!
  const [titulo, dicaTeclas] = [...legenda.children]
  expect(titulo.textContent).toBe('Como foi?')
  expect(dicaTeclas.textContent).toBe('Atalhos do teclado: 1 a 4')
  expect(dicaTeclas.className).toContain('hidden')
  expect(dicaTeclas.className).toContain('md:inline')
})
