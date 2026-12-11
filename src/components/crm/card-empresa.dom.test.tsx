// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import { CardEmpresa } from './card-empresa'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
let root: ReturnType<typeof createRoot>
let host: HTMLDivElement
afterEach(async () => { if (root) await act(async () => root.unmount()); host?.remove() })
const empresa: ResumoEmpresa = { referencia: { tipo: 'cadastro', empresaId: 'id' }, id: 'id', nome: 'Nome muito comprido '.repeat(20), cnpj: null, cnae: null, atividade: null, bairro: null, cidade: null, uf: null, origens: ['google'], recebidaEm: null, situacao: 'sem_interesse', versao: 42, negociacaoId: null }
test('callbacks recebem referência, gatilho de consulta e versão opaca', async () => {
  const ver = vi.fn(), acionar = vi.fn()
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => root.render(<CardEmpresa empresa={empresa} aoVer={ver} aoAcionar={acionar} />))
  expect(host.querySelector('h3')?.textContent).toBe(empresa.nome)
  expect(host.textContent).toContain('Não informado')
  const gatilho = [...host.querySelectorAll('button')].find(b => b.textContent === 'Ver empresa')!
  await act(async () => gatilho.click())
  await act(async () => [...host.querySelectorAll('button')].find(b => b.textContent === 'Retomar atendimento')!.click())
  expect(ver).toHaveBeenCalledWith(empresa.referencia, gatilho)
  expect(acionar).toHaveBeenCalledWith({ tipo: 'retomar', rotulo: 'Retomar atendimento', empresaId: 'id', versao: 42 })
  await act(async () => root.render(<CardEmpresa empresa={{ ...empresa, id: null, versao: null, referencia: { tipo: 'busca', buscaId: 'busca', cnpj: '12345678000199' } }} aoVer={ver} aoAcionar={acionar} />))
  expect(host.querySelectorAll('button')).toHaveLength(1)
})

test('composição informativa não renderiza comandos mesmo com versão recebida; responsável é metadado', async()=>{
  host=document.createElement('div');document.body.append(host);root=createRoot(host)
  const ver=vi.fn()
  await act(async()=>root.render(<CardEmpresa empresa={empresa} responsavel={{id:'dono',nome:'Ana',ativo:false}} aoVer={ver} />))
  expect(host.textContent).toContain('Ana')
  expect(host.textContent).toContain('Inativo')
  expect(host.textContent).not.toContain('Retomar atendimento')
  expect(host.querySelectorAll('button')).toHaveLength(1)
  const gatilho = host.querySelector('button')!
  await act(async()=>gatilho.click())
  expect(ver).toHaveBeenCalledWith(empresa.referencia, gatilho)
})

test('card de cadastro mostra os dois telefones e não mostra Atividade', async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  await act(async () => root.render(<CardEmpresa empresa={{ ...empresa, atividade: 'Comércio varejista', telefones: ['1133334444', '11977776666'], contatoNome: 'Maria', whatsappConfirmado: '1133334444' }} aoVer={vi.fn()} />))
  expect(host.querySelector('a[href="tel:+551133334444"]')).not.toBeNull()
  expect(host.querySelector('a[href="tel:+5511977776666"]')).not.toBeNull()
  expect(host.textContent).toContain('Contato: Maria')
  expect(host.querySelector('[aria-label="WhatsApp confirmado"]')).not.toBeNull()
  expect(host.textContent).not.toContain('Atividade')
  expect(host.textContent).not.toContain('Comércio varejista')
})

test('card da busca salva e card indisponível ou arquivado não mostram telefones', async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  const comTelefone = { ...empresa, telefones: ['1133334444'] }
  await act(async () => root.render(<CardEmpresa empresa={{ ...comTelefone, id: null, versao: null, referencia: { tipo: 'busca', buscaId: 'busca', cnpj: '12345678000199' } }} aoVer={vi.fn()} />))
  expect(host.querySelector('a[href^="tel:"]')).toBeNull()
  expect(host.textContent).not.toContain('Sem telefone cadastrado')
  for (const situacao of ['indisponivel', 'arquivada'] as const) {
    await act(async () => root.render(<CardEmpresa empresa={{ ...comTelefone, situacao }} aoVer={vi.fn()} />))
    expect(host.querySelector('a[href^="tel:"]')).toBeNull()
    expect(host.textContent).not.toContain('Sem telefone cadastrado')
  }
  await act(async () => root.render(<CardEmpresa empresa={empresa} aoVer={vi.fn()} />))
  expect(host.querySelector('a[href^="tel:"]')).toBeNull()
})

test('contador de tentativas aparece com 1 ou mais e some com 0 ou ausente', async () => {
  host = document.createElement('div'); document.body.append(host); root = createRoot(host)
  const comTelefones = { ...empresa, telefones: ['11987651201'] }
  await act(async () => root.render(<CardEmpresa empresa={{ ...comTelefones, tentativas: 3 }} aoVer={vi.fn()} />))
  expect(host.textContent).toContain('3 tentativas')
  await act(async () => root.render(<CardEmpresa empresa={{ ...comTelefones, tentativas: 0 }} aoVer={vi.fn()} />))
  expect(host.textContent).not.toMatch(/tentativa/)
  await act(async () => root.render(<CardEmpresa empresa={comTelefones} aoVer={vi.fn()} />))
  expect(host.textContent).not.toMatch(/tentativa/)
})
