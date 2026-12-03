import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
vi.mock('@/src/server/autenticacao/guarda',()=>({exigir:async()=>({usuarioId:'eu'})}))
vi.mock('@/src/features/fila/consulta',()=>({lerMinhasEmpresas:async()=>({ok:true,reserva:null,carteira:[],contexto:null})}))
vi.mock('@/src/features/contato/historico',()=>({lerHistorico:async()=>({ok:true,contatos:[]})}))
vi.mock('./entrada-sem-reserva',()=>({EntradaSemReserva:()=>null}))
vi.mock('./formulario',()=>({Formulario:()=>null}))
vi.mock('next/navigation',async original=>({...await original<typeof import('next/navigation')>(),useRouter:()=>({push:vi.fn()})}))
import Pagina from './page'

test('entrada da Prospecção é a central aprovada com origem e ações explícitas',async()=>{
  const html = renderToStaticMarkup(await Pagina({searchParams:Promise.resolve({})}))
  for(const texto of ['Escolha o que você quer fazer.','Origem das empresas','Planejar buscas','Buscar novas empresas']) expect(html).toContain(texto)
  expect(html).toContain('action="/fila/localizar"')
  expect(html).not.toContain('Escolha uma lista para prospectar')
})

test('os três caminhos do hub mostram carregamento no próprio botão', async()=>{
  const html=renderToStaticMarkup(await Pagina({searchParams:Promise.resolve({})}))
  for(const href of ['/fila/google','/fila/buscar?fonte=banco']) {
    expect(html).toMatch(new RegExp(`<a[^>]*href="${href.replace('?','\\?')}"[^>]*>[\\s\\S]*?data-slot="indicador-pendente"[\\s\\S]*?</a>`))
  }
  expect(html).toMatch(/<button[^>]*type="submit"[^>]*>[\s\S]*?data-slot="indicador-pendente"[\s\S]*?Localizar empresas<\/button>/)
})

 test('Sem interesse é quarta origem visual, sem card separado de arquivo', async()=>{
  const html=renderToStaticMarkup(await Pagina({searchParams:Promise.resolve({})}))
  expect(html).toContain('<option value="sem_interesse">Sem interesse</option>')
  expect(html).not.toContain('Consultar arquivo')
  expect(html).not.toContain('href="/fila/sem-interesse"')
 })
