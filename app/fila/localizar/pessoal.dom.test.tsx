// @vitest-environment jsdom
import { act, StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
const push=vi.fn()
const refresh=vi.hoisted(()=>vi.fn())
const iniciar=vi.hoisted(()=>vi.fn())
const caminho=vi.hoisted(()=>({atual:'/fila/localizar'}))
vi.mock('next/navigation',()=>({useRouter:()=>({push,refresh}),usePathname:()=>caminho.atual}))
vi.mock('../atendimento/acoes',()=>({iniciarAtendimentoAcao:iniciar,retomarAtendimentoAcao:iniciar}))
vi.mock('./reservar',()=>({Reservar:()=> <button>Reservar para ligar</button>}))
import { LocalizarPessoal } from './pessoal'
import { textoDoMotivo } from '@/src/features/contato/mensagens'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import type { ConsultaAtendimentoPessoal } from '@/src/server/prospeccao-pessoal'
type EmpresaPessoal = ConsultaAtendimentoPessoal['empresas'][number]
const dados={empresas:[],total:0,nichos:['Armarinhos','Brinquedos'],bairros:['Brás · São Paulo/SP']}
const limpar:(()=>void)[]=[]
afterEach(()=>{limpar.splice(0).forEach(f=>f());push.mockClear();refresh.mockClear();iniciar.mockReset();sessionStorage.clear();caminho.atual='/fila/localizar'})
async function montar(filtros:FiltrosPessoais={origem:'google'},empresas:EmpresaPessoal[]=[],recolhido=false){
  const div=document.createElement('div');document.body.append(div)
  const root=createRoot(div)
  await act(async()=>root.render(<LocalizarPessoal filtros={filtros} dados={{...dados,empresas,total:empresas.length}} recolhido={recolhido}/>))
  limpar.push(()=>{act(()=>root.unmount());div.remove()})
  return div
}
test('Enter/submissão recolhe filtros, mantém origem e permite reabrir',async()=>{
  const div=await montar()
  const form=div.querySelector('form')!
  await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
  expect(form.hidden).toBe(true)
  expect(push).toHaveBeenCalledWith(expect.stringContaining('origem=google'),{scroll:false})
  expect(push.mock.calls[0][0]).toContain('pesquisado=1')
  const editar=[...div.querySelectorAll('button')].find(b=>b.textContent==='Editar filtros')!
  await act(async()=>editar.click())
  expect(form.hidden).toBe(false)
})
test('nicho limpa o bairro anterior ao consultar opções dependentes',async()=>{
  const div=await montar()
  const nicho=div.querySelector<HTMLSelectElement>('select[name=nicho]')!
  const endereco=div.querySelector<HTMLSelectElement>('select[name=endereco]')!
  endereco.value='Brás · São Paulo/SP'
  nicho.value='Brinquedos'
  await act(async()=>nicho.dispatchEvent(new Event('change',{bubbles:true})))
  expect(push.mock.calls[0][0]).toContain('nicho=Brinquedos')
  expect(push.mock.calls[0][0]).not.toContain('endereco=')
})

test('continuação abre a rota lateral sem perder filtros, página ou rolagem da consulta',async()=>{
  const filtros={origem:'google',nicho:'Brinquedos',pagina:'2'}
  const empresa:EmpresaPessoal={id:'00000000-0000-4000-8000-000000000123',nome:'Minha empresa',cnpj:null,cnae:null,cep:null,porte:null,abertura:null,bairro:null,cidade:null,uf:null,origens:['google'],nichos:['Brinquedos'],regioes:[],entrada:'2026-10-23T12:00:00Z',situacao:'atendimento',referencia:{tipo:'cadastro',empresaId:'00000000-0000-4000-8000-000000000123'},versao:2,atividade:null,recebidaEm:null,negociacaoId:null}
  const div=await montar(filtros,[empresa],true)
  const continuar=[...div.querySelectorAll('button')].find(b=>b.textContent==='Continuar atendimento')!
  await act(async()=>continuar.click())
  const url=new URL(push.mock.calls[0][0],'http://localhost')
  expect(url.pathname).toBe('/fila/localizar/atendimento/'+empresa.id)
  expect(push).toHaveBeenCalledWith(expect.any(String), { scroll: false })
  expect(url.searchParams.get('origem')).toBe('google')
  expect(url.searchParams.get('pagina')).toBe('2')
  expect(url.searchParams.get('nicho')).toBe('Brinquedos')
  expect(url.searchParams.get('pesquisado')).toBe('1')
  expect(url.searchParams.has('grupo')).toBe(false)
})


test('lista de resultados é região que esmaece enquanto a pesquisa ou a página troca',async()=>{
  const div=await montar({origem:'google'})
  const regiao=div.querySelector('section[aria-labelledby="minhas-empresas-titulo"]')
  expect(regiao?.hasAttribute('data-regiao-pendente')).toBe(true)
  expect(regiao!.getAttribute('aria-busy')).toBe('false')
})

test('resultado vazio explica a pesquisa e oferece editar filtros como ação local',async()=>{
  const div=await montar({origem:'google'},[],true)
  expect(div.querySelector('form')!.hidden).toBe(true)
  const titulo=[...div.querySelectorAll('h3')].find(h=>h.textContent==='Nenhuma empresa com esses filtros')
  expect(titulo).toBeDefined()
  const card=titulo!.closest('[data-slot="card"]')!
  expect(card.textContent).toContain('Edite os filtros ou busque novas empresas na Prospecção.')
  const editar=[...card.querySelectorAll('button')].find(b=>b.textContent==='Editar filtros')!
  expect(editar).toBeDefined()
  expect(editar.type).toBe('button')
  await act(async()=>editar.click())
  expect(div.querySelector('form')!.hidden).toBe(false)
})

 test.each([false,true])('situação Sem interesse fica visível, inclusive recolhida=%s; limpar conserva recorte',async recolhido=>{
  const div=await montar({disponibilidade:'sem_interesse',nome:'Aurora',nicho:'Armarinhos'},[],recolhido)
  const resultados=div.querySelector('section[aria-labelledby="minhas-empresas-titulo"]')!
  expect(resultados.querySelector('header')?.textContent).toContain('Sem interesse')
  const link=div.querySelector<HTMLAnchorElement>('a')!
  expect(link.getAttribute('href')).toBe('/fila/localizar?disponibilidade=sem_interesse&pagina=1')
  const form=div.querySelector('form')!
  await act(async()=>form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})))
  expect(push.mock.calls[0][0]).toContain('disponibilidade=sem_interesse')
 })

function empresaPessoal(id:string,situacao:string,extra:Partial<EmpresaPessoal>={}):EmpresaPessoal {
  return {id,nome:'Empresa '+id,cnpj:null,cnae:null,cep:null,porte:null,abertura:null,bairro:null,cidade:null,uf:null,origens:['banco'],nichos:[],regioes:[],entrada:'2026-10-23T12:00:00Z',situacao,referencia:{tipo:'cadastro',empresaId:id},versao:2,atividade:null,recebidaEm:null,negociacaoId:null,...extra} as EmpresaPessoal
}
const filtrosPagina={origem:'banco',pagina:'1'}
const consultaPagina='/fila/localizar?origem=banco&pagina=1&pesquisado=1'
function palco(){
  const div=document.createElement('div');document.body.append(div)
  const root=createRoot(div)
  limpar.push(()=>{act(()=>root.unmount());div.remove()})
  const mostrar=async(empresas:EmpresaPessoal[],total=empresas.length,filtros:FiltrosPessoais=filtrosPagina)=>act(async()=>root.render(<StrictMode><LocalizarPessoal filtros={filtros} dados={{...dados,empresas,total}} recolhido/></StrictMode>))
  return {div,mostrar}
}
const botao=(div:HTMLElement,nome:string)=>[...div.querySelectorAll('button')].find(b=>b.textContent===nome)

test('pedido sem próxima mostra Fim desta página com o aviso e Abrir, e Continuar relê a página',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:null,aviso:{texto:'Aurora foi para o Funil.',href:'/funil?negociacao=n1'}}))
  const {div,mostrar}=palco()
  const lista=[empresaPessoal('a','atendimento')]
  await mostrar(lista)
  expect(div.textContent).toContain('Fim desta página')
  expect(div.textContent).toContain('Aurora foi para o Funil.')
  const abrir=[...div.querySelectorAll('a')].find(a=>a.textContent==='Abrir')!
  expect(abrir.getAttribute('href')).toBe('/funil?negociacao=n1')
  expect(sessionStorage.getItem('crm:proxima-localizar:v1')).toBeNull()
  expect(document.activeElement).toBe(botao(div,'Continuar'))
  await act(async()=>botao(div,'Continuar')!.click())
  expect(refresh).toHaveBeenCalledOnce()
  await mostrar([...lista])
  expect(div.textContent).not.toContain('Fim desta página')
  expect(push).not.toHaveBeenCalled()
})

test('Continuar segue para a página seguinte só quando a página relida não tem card de atendimento',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:null,aviso:null}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','atendimento')],45)
  await act(async()=>botao(div,'Continuar')!.click())
  await mostrar([empresaPessoal('s','sem_interesse')],45)
  expect(push).toHaveBeenCalledExactlyOnceWith('/fila/localizar?origem=banco&pagina=2&pesquisado=1')
})

test('pedido com próxima nesta página inicia o card uma vez, e refresh ou nova leitura não repetem',async()=>{
  iniciar.mockResolvedValue({ok:true,versao:3,repetida:false,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'b'}}})
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:'b',aviso:{texto:'Empresa a foi para Sem interesse.',href:'/fila/localizar?origem=banco&disponibilidade=sem_interesse&pagina=1'}}))
  const {div,mostrar}=palco()
  const lista=[empresaPessoal('a','atendimento'),empresaPessoal('b','a_contatar'),empresaPessoal('c','a_contatar')]
  await mostrar(lista)
  expect(iniciar).toHaveBeenCalledOnce()
  expect(Object.fromEntries(iniciar.mock.calls[0][0]).id).toBe('b')
  expect(push).toHaveBeenCalledExactlyOnceWith('/fila/localizar/atendimento/b?origem=banco&pagina=1&pesquisado=1',{scroll:false})
  const ordem=JSON.parse(sessionStorage.getItem('crm:ordem-localizar:v1')!)
  expect(ordem).toEqual({consulta:consultaPagina,itens:[{empresaId:'a',tipo:'continuar'},{empresaId:'b',tipo:'iniciar'},{empresaId:'c',tipo:'iniciar'}],aviso:{texto:'Empresa a foi para Sem interesse.',href:'/fila/localizar?origem=banco&disponibilidade=sem_interesse&pagina=1'},avisoPara:'b'})
  expect(div.textContent).not.toContain('Fim desta página')
  await mostrar([...lista])
  await mostrar([...lista])
  expect(iniciar).toHaveBeenCalledOnce()
})

test('pedido só é lido com a lista de volta na consulta, não com o painel aberto',async()=>{
  caminho.atual='/fila/localizar/atendimento/a'
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:null,aviso:null}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','atendimento')])
  expect(div.textContent).not.toContain('Fim desta página')
  expect(sessionStorage.getItem('crm:proxima-localizar:v1')).not.toBeNull()
  caminho.atual='/fila/localizar'
  await mostrar([empresaPessoal('a','atendimento')])
  expect(div.textContent).toContain('Fim desta página')
})

test('pedido com mais de 30 s não inicia a próxima nem mostra o fim da página, e sai da sessão',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now()-30_001,consulta:consultaPagina,empresaId:'b',aviso:{texto:'Empresa a foi para o Funil.',href:'/funil?negociacao=n1'}}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','atendimento'),empresaPessoal('b','a_contatar')])
  expect(iniciar).not.toHaveBeenCalled()
  expect(push).not.toHaveBeenCalled()
  expect(div.textContent).not.toContain('Empresa a foi para o Funil.')
  expect(sessionStorage.getItem('crm:proxima-localizar:v1')).toBeNull()
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now()-30_001,consulta:consultaPagina,empresaId:null,aviso:null}))
  await mostrar([empresaPessoal('a','atendimento'),empresaPessoal('b','a_contatar')])
  expect(div.textContent).not.toContain('Fim desta página')
})

const INDISPONIVEL='Esta empresa não está mais disponível para atendimento.'
const ocorrencias=(div:HTMLElement,texto:string)=>div.textContent!.split(texto).length-1
test('próxima que saiu da página não inicia nada e a lista mostra o aviso e que ela não está mais disponível',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:'sumiu',aviso:{texto:'Empresa a foi para o Funil.',href:'/funil?negociacao=n1'}}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','em_negociacao',{negociacaoId:'n1'})])
  expect(iniciar).not.toHaveBeenCalled()
  const bloco=div.querySelector('[role=status] a')!.closest('[role=status]')!
  expect(bloco.textContent).toContain('Empresa a foi para o Funil.')
  expect(bloco.textContent).toContain(INDISPONIVEL)
  expect(div.textContent).not.toContain('Fim desta página')
  await mostrar([empresaPessoal('a','em_negociacao',{negociacaoId:'n1'}),empresaPessoal('sumiu','a_contatar')])
  expect(iniciar).not.toHaveBeenCalled()
})

test('próxima sem aviso que saiu da página ainda mostra que ela não está mais disponível',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:'sumiu',aviso:null}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','atendimento')])
  expect(ocorrencias(div,INDISPONIVEL)).toBe(1)
  expect(iniciar).not.toHaveBeenCalled()
})

test('próxima cuja ação mudou: o card avisa, e o aviso de destino fica na lista sem repetir a mensagem',async()=>{
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:'b',aviso:{texto:'Empresa a foi para o Funil.',href:'/funil?negociacao=n1'}}))
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','em_negociacao',{negociacaoId:'n1'}),empresaPessoal('b','em_negociacao',{negociacaoId:'n2'})])
  expect(iniciar).not.toHaveBeenCalled()
  expect(div.textContent).toContain('Empresa a foi para o Funil.')
  // O card mostra o erro do clique; a mensagem de quem saiu da página fica só na lista.
  expect([...div.querySelectorAll('li')][1].querySelector('[role=alert]')?.textContent).toBe(textoDoMotivo('desatualizada'))
  expect(ocorrencias(div,INDISPONIVEL)).toBe(0)
})

test('próxima com o card ocupado não inicia de novo, e a lista mostra o aviso e que ela não está disponível',async()=>{
  iniciar.mockResolvedValueOnce({ok:false,motivo:'conflito'})
  const {div,mostrar}=palco()
  const lista=[empresaPessoal('a','atendimento'),empresaPessoal('b','a_contatar')]
  await mostrar(lista)
  await act(async()=>[...[...div.querySelectorAll('li')][1].querySelectorAll('button')].find(b=>b.textContent==='Iniciar atendimento')!.click())
  expect(iniciar).toHaveBeenCalledOnce()
  sessionStorage.setItem('crm:proxima-localizar:v1',JSON.stringify({criadoEm:Date.now(),consulta:consultaPagina,empresaId:'b',aviso:{texto:'Empresa a foi para Sem interesse.',href:'/fila/localizar?origem=banco&disponibilidade=sem_interesse&pagina=1'}}))
  await mostrar([...lista])
  expect(iniciar).toHaveBeenCalledOnce()
  const bloco=div.querySelector('[role=status] a')!.closest('[role=status]')!
  expect(bloco.textContent).toContain('Empresa a foi para Sem interesse.')
  expect(bloco.textContent).toContain(INDISPONIVEL)
})

test('clique em Iniciar no card guarda a ordem desta página antes de abrir o painel',async()=>{
  iniciar.mockResolvedValue({ok:true,versao:3,repetida:false,leituraDestino:{ok:true,destino:{tipo:'atendimento',empresaId:'b'}}})
  const {div,mostrar}=palco()
  await mostrar([empresaPessoal('a','sem_interesse'),empresaPessoal('b','a_contatar'),empresaPessoal('c','atendimento')])
  const card=[...div.querySelectorAll('li')][1]
  await act(async()=>[...card.querySelectorAll('button')].find(b=>b.textContent==='Iniciar atendimento')!.click())
  expect(JSON.parse(sessionStorage.getItem('crm:ordem-localizar:v1')!)).toEqual({consulta:consultaPagina,itens:[{empresaId:'b',tipo:'iniciar'},{empresaId:'c',tipo:'continuar'}]})
  expect(push).toHaveBeenCalledWith('/fila/localizar/atendimento/b?origem=banco&pagina=1&pesquisado=1',{scroll:false})
})
