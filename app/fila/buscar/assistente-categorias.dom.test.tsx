// @vitest-environment jsdom
import { act, type ComponentProps } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import type { SugestaoBanco } from '@/src/lib/assistente-ia-banco'
import { bancoInicial } from '@/src/lib/banco-empresas'
import type { CategoriaBanco } from '@/src/lib/assistente-ia-categorias-banco'
import { categoriasBanco } from '@/src/server/busca-empresas/categorias-banco'
import { AssistenteCategoriasBanco } from './assistente-categorias'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))

let raiz: ReturnType<typeof createRoot> | null = null
let host: HTMLDivElement | null = null
afterEach(async () => {
  if (raiz) await act(async () => raiz!.unmount())
  host?.remove()
  raiz = null
})

type Props = ComponentProps<typeof AssistenteCategoriasBanco>

async function abrir(extra: Partial<Props> = {}) {
  const props: Props = {
    categorias: categoriasBanco(), bloqueado: false, filtrosAtuais: bancoInicial(), regioesAtuais: [],
    quantidadeAtual: '20', restante: 50, aoAplicar: vi.fn(), gerarAcao: vi.fn(), ...extra,
  }
  host = document.createElement('div')
  document.body.append(host)
  raiz = createRoot(host)
  await act(async () => raiz!.render(<AssistenteCategoriasBanco {...props} />))
  await clicar('Sugerir filtros com IA', host)
  return { props, painel: document.querySelector<HTMLElement>('[role="dialog"][data-painel-lateral]')! }
}

function clicar(nome: string, escopo: ParentNode = document) {
  return act(async () => {
    [...escopo.querySelectorAll('button')].find(botao => botao.textContent?.trim() === nome)!.click()
  })
}

function botao(nome: string, escopo: ParentNode) {
  return [...escopo.querySelectorAll('button')].find(item => item.textContent?.trim() === nome)
}

function digitar(campo: HTMLInputElement, texto: string) {
  return act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(campo, texto)
    campo.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

async function escolherCategoria(painel: HTMLElement, consulta: string, nome: string) {
  const campo = painel.querySelector<HTMLInputElement>('[name="categoria"]')!
  await act(async () => campo.focus())
  await digitar(campo, consulta)
  const opcao = [...painel.querySelectorAll<HTMLElement>('[role="option"]')].find(item => item.firstElementChild?.textContent === nome)
  expect(opcao, nome).toBeDefined()
  await act(async () => opcao!.click())
}

function tipo(painel: HTMLElement, rotulo: string) {
  return [...painel.querySelectorAll<HTMLInputElement>('input[type="radio"][name="tipo"]')]
    .find(radio => radio.labels?.[0]?.textContent?.trim() === rotulo)!
}

function caixas(painel: HTMLElement) {
  return [...painel.querySelectorAll<HTMLInputElement>('input[type="checkbox"][name="cnae"]')]
}

test('escolher categoria e tipo mostra os CNAEs do tipo sem chamar a IA', async () => {
  const { props, painel } = await abrir()
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  expect(caixas(painel)).toHaveLength(0)
  await act(async () => tipo(painel, 'Serviços').click())
  expect(caixas(painel).map(caixa => caixa.value)).toEqual(['4321500', '8020001', '6190601'])
  expect(caixas(painel)[0].closest('label')!.textContent).toContain('11 de 11 produtos')
  expect(props.gerarAcao).not.toHaveBeenCalled()
})

test('só o primeiro CNAE vem marcado e Aplicar grava os marcados em cnaes', async () => {
  const { props, painel } = await abrir()
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(painel, 'Serviços').click())
  expect(caixas(painel).map(caixa => caixa.checked)).toEqual([true, false, false])
  await act(async () => caixas(painel)[1].click())
  await clicar('Aplicar filtros', painel)
  expect(props.aoAplicar).toHaveBeenCalledExactlyOnceWith({ cnaes: ['4321500', '8020001'] }, undefined, undefined)
  expect(painel.isConnected).toBe(false)
})

test('categoria com um tipo só já vem com ele marcado', async () => {
  const cameras = categoriasBanco().find(categoria => categoria.id === 'cameras')!
  const soLojas: CategoriaBanco = { ...cameras, cnaes: cameras.cnaes.filter(cnae => cnae.tipo === 'lojas') }
  const { painel } = await abrir({ categorias: [soLojas] })
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  expect(tipo(painel, 'Lojas').checked).toBe(true)
  expect(caixas(painel).length).toBeGreaterThan(0)
})

test('sem nenhuma caixa marcada, Aplicar fica indisponível', async () => {
  const { painel } = await abrir()
  expect(botao('Aplicar filtros', painel)!.disabled).toBe(true)
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(painel, 'Serviços').click())
  expect(botao('Aplicar filtros', painel)!.disabled).toBe(false)
  await act(async () => caixas(painel)[0].click())
  expect(botao('Aplicar filtros', painel)!.disabled).toBe(true)
})

test('trocar o tipo volta a marcar só o primeiro CNAE do novo tipo', async () => {
  const { painel } = await abrir()
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(painel, 'Serviços').click())
  await act(async () => caixas(painel)[1].click())
  await act(async () => tipo(painel, 'Distribuidores').click())
  const marcadas = caixas(painel).filter(caixa => caixa.checked).map(caixa => caixa.value)
  expect(marcadas).toEqual(['4649401'])
})

test('a busca de categoria acha a categoria pelo nome de um produto dela', async () => {
  const { painel } = await abrir()
  await escolherCategoria(painel, 'caneta', 'Minicâmeras espiãs')
})

test('Aplicar avisa quando os CNAEs do rascunho serão substituídos', async () => {
  const { painel } = await abrir({ filtrosAtuais: { ...bancoInicial(), cnaes: ['4755502'] } })
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(painel, 'Serviços').click())
  expect(painel.textContent).toContain('Filtros do rascunho que serão substituídos')
  expect(painel.textContent).toContain('CNAEs principais')
})

async function prepararRefinar(extra: Partial<Props> = {}) {
  const aberto = await abrir(extra)
  await escolherCategoria(aberto.painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(aberto.painel, 'Serviços').click())
  await clicar('Refinar busca com IA', aberto.painel)
  return aberto
}

function controle<T extends HTMLElement>(painel: HTMLElement, rotulo: string) {
  return [...painel.querySelectorAll('label')].find(label => label.textContent?.trim().startsWith(rotulo))?.control as T | null | undefined
}

function escolher(campo: HTMLSelectElement, valor: string) {
  return act(async () => {
    campo.value = valor
    campo.dispatchEvent(new Event('change', { bubbles: true }))
  })
}

function escrever(campo: HTMLTextAreaElement | HTMLInputElement, texto: string) {
  return act(async () => {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value')!.set!.call(campo, texto)
    campo.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

const vigilancia: SugestaoBanco = {
  titulo: 'Empresas de vigilância', descricao: 'Instalam câmeras para clientes.',
  cnaes: [{ codigo: '8020001', descricao: 'Atividades de monitoramento de sistemas de segurança eletrônico' }],
  palavras: ['vigilancia'],
}

test('Refinar mostra Você define com contato e quantidade do formulário', async () => {
  const { painel } = await prepararRefinar({ filtrosAtuais: { ...bancoInicial(), contato: 'celular' }, quantidadeAtual: '15', restante: 40 })
  expect(painel.textContent).toContain('Você define')
  expect(controle<HTMLSelectElement>(painel, 'Contato disponível')!.value).toBe('celular')
  const quantidade = controle<HTMLInputElement>(painel, 'Quantidade')!
  expect(quantidade.value).toBe('15')
  expect(quantidade.max).toBe('40')
})

test('Gerar sugestões só existe dentro de Refinar e manda categoria, tipo, especialidade e detalhes', async () => {
  const { props, painel } = await abrir({ gerarAcao: vi.fn(async () => ({ ok: true as const, valor: { sugestoes: [vigilancia] } })) })
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await act(async () => tipo(painel, 'Serviços').click())
  expect(botao('Gerar sugestões', painel)).toBeUndefined()
  await clicar('Refinar busca com IA', painel)
  await escolher(controle<HTMLSelectElement>(painel, 'Especialidade do negócio')!, 'Monitoramento')
  await escrever(controle<HTMLTextAreaElement>(painel, 'Detalhes da busca')!, 'Empresas que atendem condomínios.')
  await clicar('Gerar sugestões', painel)
  expect(props.gerarAcao).toHaveBeenCalledExactlyOnceWith({
    produto: { categoria: 'cameras' }, tipo: 'servicos', especialidade: 'Monitoramento', detalhes: 'Empresas que atendem condomínios.',
  })
})

test('sem tipo, Gerar sugestões fica indisponível com a orientação', async () => {
  const { painel } = await abrir()
  await escolherCategoria(painel, 'câmeras', 'Câmeras de segurança')
  await clicar('Refinar busca com IA', painel)
  expect(botao('Gerar sugestões', painel)!.disabled).toBe(true)
  expect(painel.textContent).toContain('Escolha o tipo de empresa')
})

test('quantidade fora do limite do dia impede gerar', async () => {
  const { props, painel } = await prepararRefinar({ quantidadeAtual: '10', restante: 5 })
  const quantidade = controle<HTMLInputElement>(painel, 'Quantidade')!
  expect(quantidade.max).toBe('5')
  expect(painel.textContent).toContain('Informe uma quantidade de 1 a 5.')
  expect(botao('Gerar sugestões', painel)!.disabled).toBe(true)
  await escrever(quantidade, '5')
  expect(botao('Gerar sugestões', painel)!.disabled).toBe(false)
  expect(props.gerarAcao).not.toHaveBeenCalled()
})

test('com sugestão escolhida, Aplicar usa a sugestão inteira e leva contato e quantidade', async () => {
  const { props, painel } = await prepararRefinar({ gerarAcao: vi.fn(async () => ({ ok: true as const, valor: { sugestoes: [vigilancia] } })) })
  expect(caixas(painel).find(caixa => caixa.value === '4321500')!.checked).toBe(true)
  await clicar('Gerar sugestões', painel)
  expect(painel.textContent).toContain('Empresas de vigilância')
  await clicar('Aplicar filtros', painel)
  expect(props.aoAplicar).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ cnaes: ['8020001'], palavras: ['vigilancia'], contato: 'telefoneoucelular' }), undefined, '20')
  const campos = vi.mocked(props.aoAplicar).mock.calls[0][0]
  expect(campos.cnaes).not.toContain('4321500')
})

test('trocar categoria ou tipo descarta as sugestões', async () => {
  const { painel } = await prepararRefinar({ gerarAcao: vi.fn(async () => ({ ok: true as const, valor: { sugestoes: [vigilancia] } })) })
  await clicar('Gerar sugestões', painel)
  expect(painel.textContent).toContain('Empresas de vigilância')
  await act(async () => tipo(painel, 'Lojas').click())
  expect(painel.textContent).not.toContain('Empresas de vigilância')
})

test('a revisão do perfil não oferece contato', async () => {
  const comContato = { ...vigilancia, perfilEmpresa: {
    portes: { valor: ['ME'], motivo: 'Pequenas empresas.' },
    contato: { valor: 'email', motivo: 'Permite enviar o catálogo.' },
  } } as SugestaoBanco
  const { painel } = await prepararRefinar({ gerarAcao: vi.fn(async () => ({ ok: true as const, valor: { sugestoes: [comContato] } })) })
  await clicar('Gerar sugestões', painel)
  expect(painel.textContent).toContain('Porte sugerido')
  expect(painel.textContent).not.toContain('Contato disponível sugerido')
})

test('recolher Refinar depois de gerar não perde contato e quantidade ao aplicar', async () => {
  const { props, painel } = await prepararRefinar({ gerarAcao: vi.fn(async () => ({ ok: true as const, valor: { sugestoes: [vigilancia] } })) })
  await escolher(controle<HTMLSelectElement>(painel, 'Contato disponível')!, 'email')
  await escrever(controle<HTMLInputElement>(painel, 'Quantidade')!, '5')
  await clicar('Gerar sugestões', painel)
  await clicar('Refinar busca com IA', painel)
  await clicar('Aplicar filtros', painel)
  expect(props.aoAplicar).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ cnaes: ['8020001'], contato: 'email' }), undefined, '5')
})
