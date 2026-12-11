// @vitest-environment jsdom
import { act, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { beforeEach, afterEach, expect, test, vi } from 'vitest'
const gravar = vi.hoisted(() => vi.fn())
const preparar = vi.hoisted(() => vi.fn())
const refresh = vi.hoisted(() => vi.fn())
vi.mock('./acao', () => ({ registrarContatoAcao: gravar, prepararContatoAcao: preparar }))
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }))
import { FormularioContato } from './formulario'
import { descartarRascunhoContato, rascunhoInicial } from './rascunho'
let root: ReturnType<typeof createRoot>, host: HTMLDivElement
beforeEach(() => { sessionStorage.clear(); vi.resetAllMocks(); preparar.mockResolvedValue({ ok:true, fase:'inicial', empresa:{versao:8,situacao:'atendimento'} }); host=document.createElement('div');document.body.append(host);root=createRoot(host) })
afterEach(async()=>{await act(async()=>root.unmount());host.remove()})
async function montar(id='A', versao=2) { await act(async()=>root.render(<FormularioContato empresaId={id} versao={versao} fase="inicial" />)) }
async function nota(texto:string) { await act(async()=>{ const campo=host.querySelector('textarea')!;Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value')!.set!.call(campo,texto);campo.dispatchEvent(new Event('input',{bubbles:true})) }) }
async function escolher(tipo='nao_atendeu') { await act(async()=>host.querySelector<HTMLInputElement>(`input[value=${tipo}]`)!.click()) }
async function enviar() { await act(async()=>host.querySelector('form')!.requestSubmit()) }
test('DTO próprio indisponível sem envio não habilita comando novo no editor preparado',async()=>{
  preparar.mockResolvedValue({ok:true,fase:'inicial',empresa:{situacao:'indisponivel',versao:10}})
  await act(async()=>root.render(<FormularioContato empresaId="A" />))
  expect(host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true)
  await enviar()
  expect(gravar).not.toHaveBeenCalled()
})
test('preparação indisponível e recusa temporária de auth preservam replay desconhecido até nova tentativa',async()=>{
  gravar.mockRejectedValueOnce(new Error('Resposta perdida'))
  await montar();await escolher();await nota('Original');await enviar()
  const primeiro=Object.fromEntries(gravar.mock.calls[0][1])
  await act(async()=>root.render(null))
  preparar.mockResolvedValue({ok:false,motivo:'sem_permissao'})
  await act(async()=>root.render(<FormularioContato empresaId="A" />))
  gravar.mockResolvedValueOnce({ok:false,motivo:'sem_permissao',erro:'Acesso indisponível'})
  await enviar()
  expect(gravar).toHaveBeenCalledTimes(2)
  expect(Object.fromEntries(gravar.mock.calls[1][1])).toEqual(primeiro)
  const guardado=JSON.parse(sessionStorage.getItem('crm:contato:v1:A')!)
  expect(guardado.envio.resolvido).not.toBe(true)
  expect(host.textContent).not.toContain('Atualizar atendimento para novo envio')
  expect(host.querySelector('textarea')!.value).toBe('Original')
  expect(descartarRascunhoContato('A')).toBe(false)
  gravar.mockResolvedValueOnce({ok:true,repetida:true,erro:null})
  await enviar()
  expect(Object.fromEntries(gravar.mock.calls[2][1])).toEqual(primeiro)
  expect(sessionStorage.getItem('crm:contato:v1:A')).toBeNull()
})
test('restaura estado do consumidor mesmo com callback recriado a cada render',async()=>{
  const valor={...rascunhoInicial(false),nota:'Restaurada'}
  sessionStorage.setItem('crm:contato:v1:A',JSON.stringify({valor,envio:null}))
  let avisos=0
  function Consumidor(){const[draft,setDraft]=useState(rascunhoInicial(false));return <><p data-draft>{draft.nota}</p><FormularioContato empresaId="A" versao={2} fase="inicial" rascunho={draft} onDraftChange={v=>{avisos++;if(avisos>3)throw new Error('Ciclo de restauração');setDraft(v)}} /></>}
  await act(async()=>root.render(<Consumidor/>))
  expect(host.querySelector('[data-draft]')!.textContent).toBe('Restaurada')
  expect(avisos).toBe(1)
})
test('descarte explícito sem envio limpa store e editor; envio desconhecido bloqueia descarte',async()=>{
  await montar();await escolher();await nota('Descartar')
  await act(async()=>{expect(descartarRascunhoContato('A')).toBe(true)})
  expect(sessionStorage.getItem('crm:contato:v1:A')).toBeNull()
  gravar.mockRejectedValueOnce(new Error('rede'));await enviar()
  const salvo=sessionStorage.getItem('crm:contato:v1:A')
  expect(descartarRascunhoContato('A')).toBe(false)
  expect(sessionStorage.getItem('crm:contato:v1:A')).toBe(salvo)
})
test('rascunhos separados sobrevivem troca de empresa e remontagem',async()=>{
  await montar('A');await nota('Nota A');await montar('B');await nota('Nota B')
  await montar('A');expect(host.querySelector('textarea')!.value).toBe('Nota A')
  await montar('B');expect(host.querySelector('textarea')!.value).toBe('Nota B')
  expect(gravar).not.toHaveBeenCalled()
})
test('resposta perdida mantém chave, versão e entrada após remount e replay limpa só após sucesso',async()=>{
  gravar.mockRejectedValueOnce(new Error('rede'))
  await montar();await escolher();await nota('Preservar');await enviar()
  const primeiro=Object.fromEntries(gravar.mock.calls[0][1])
  expect(host.querySelector('textarea')!.value).toBe('Preservar')
  expect(host.querySelector('textarea')!.readOnly).toBe(true)
  await montar('B');await montar('A',9)
  gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:true})
  await enviar()
  expect(Object.fromEntries(gravar.mock.calls[1][1])).toEqual(primeiro)
  expect(primeiro.versao).toBe('2')
  expect(host.querySelector('textarea')!.value).toBe('')
  expect(refresh).toHaveBeenCalled()
  await escolher();await nota('Outro contato');gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:false});await enviar()
  expect(gravar.mock.calls[2][1].get('chave')).not.toBe(primeiro.chave)
  expect(gravar.mock.calls[2][1].get('versao')).toBe('8')
})
test('conflito preserva texto e exige atualizar explicitamente antes de novo comando',async()=>{
  gravar.mockResolvedValueOnce({ok:false,erro:'Empresa desatualizada',motivo:'desatualizada'})
  await montar();await escolher();await nota('Nota antiga');await enviar()
  expect(host.textContent).toContain('Empresa desatualizada')
  expect(host.querySelector('textarea')!.value).toBe('Nota antiga')
  const chave=gravar.mock.calls[0][1].get('chave')
  await act(async()=>[...host.querySelectorAll('button')].find(b=>b.textContent==='Atualizar atendimento para novo envio')!.click())
  gravar.mockResolvedValueOnce({ok:true,erro:null});await enviar()
  expect(gravar.mock.calls[1][1].get('chave')).not.toBe(chave)
  expect(gravar.mock.calls[1][1].get('versao')).toBe('8')
})
test('fase de preparação do servidor habilita acompanhamento sem posse enviada',async()=>{
  preparar.mockResolvedValueOnce({ok:true,fase:'cliente',empresa:{versao:10,situacao:'cliente'}})
  await act(async()=>root.render(<FormularioContato empresaId="cliente" posse={false} />))
  expect(host.querySelector('input[value=acompanhamento]')).not.toBeNull()
  expect(host.querySelectorAll('input[type=radio]')).toHaveLength(7)
  expect(host.querySelector('[name=posse]')).toBeNull()
  expect(host.querySelector('[name=desfecho]')).toBeNull()
  expect(host.textContent).not.toMatch(/30 dias|reserva|devolver/)
})
test.each([true,false])('arquivo após resposta perdida mantém confirmação do mesmo comando (rota direta %s)',async(direto)=>{
  const valor={tipo:'sem_interesse',nota:'Encerrar',proximoPasso:'',proximoPassoData:''}
  const comando={chave:'chave-original',versao:3,valor}
  sessionStorage.setItem('crm:contato:v1:A',JSON.stringify({valor,envio:comando}))
  gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:true})
  preparar.mockResolvedValue({ok:true,fase:'inicial',empresa:{situacao:'sem_interesse',versao:4}})
  await act(async()=>root.render(<FormularioContato empresaId="A" {...(direto?{versao:4,fase:'inicial' as const,somenteConfirmacao:true}:{})} />))
  expect(host.textContent).toContain('Confirmar envio anterior')
  await enviar()
  expect(gravar.mock.calls[0][1].get('chave')).toBe('chave-original')
  expect(gravar.mock.calls[0][1].get('versao')).toBe('3')
  if(direto)expect(host.querySelector('form')).toBeNull()
  else expect(host.querySelector<HTMLButtonElement>('button[type=submit]')!.disabled).toBe(true)
})

test.each(['callback','storage'])('sucesso confirmado conserva confirmação se falhar %s',async(falha)=>{
  const onSaved=vi.fn(()=>{if(falha==='callback')throw new Error('callback local')})
  gravar.mockImplementation(async()=>{
    if(falha==='storage')vi.spyOn(Storage.prototype,'removeItem').mockImplementation(()=>{throw new Error('storage')})
    return {ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:{tipo:'permanecer'}}}
  })
  await act(async()=>root.render(<FormularioContato empresaId="A" versao={2} fase="inicial" onSaved={onSaved}/>))
  await escolher();await nota('Registrada');await enviar()
  expect(host.textContent).toContain('Atendimento registrado.')
  expect(host.textContent).not.toContain('Não foi possível confirmar o envio.')
  expect(onSaved).toHaveBeenCalledWith('A',expect.objectContaining({ok:true}))
  expect(host.textContent).not.toContain('Confirmar envio anterior')
  vi.restoreAllMocks()
})

test('confirmar A não apaga comando B que substituiu a sessão durante a resposta',async()=>{
  const valor={...rascunhoInicial(false),tipo:'nao_atendeu',nota:'B'}
  const novo={valor,envio:{chave:'B',versao:8,valor}}
  gravar.mockImplementation(async()=>{sessionStorage.setItem('crm:contato:v1:A',JSON.stringify(novo));return {ok:true,erro:null}})
  const onSaved=vi.fn()
  await act(async()=>root.render(<FormularioContato empresaId="A" versao={2} fase="inicial" onSaved={onSaved}/>))
  await escolher();await nota('A');await enviar()
  expect(JSON.parse(sessionStorage.getItem('crm:contato:v1:A')!)).toEqual(novo)
  expect(onSaved).not.toHaveBeenCalled()
})

test('confirmação somente de replay conserva mensagem e aviso mesmo quando o destino falha',async()=>{
 const valor={...rascunhoInicial(false),tipo:'nao_atendeu',nota:'Original'}
 sessionStorage.setItem('crm:contato:v1:A',JSON.stringify({valor,envio:{chave:'original',versao:2,valor}}))
 gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:true,leituraDestino:{ok:false,motivo:'leitura_indisponivel'}})
 await act(async()=>root.render(<FormularioContato empresaId="A" versao={3} fase="inicial" somenteConfirmacao/>))
 await enviar()
 expect(host.textContent).toContain('Envio anterior confirmado.')
 expect(host.textContent).toContain('Não foi possível abrir o destino.')
 expect(host.querySelector('form')).toBeNull()
})

test('iniciar na própria rota prepara edição com versão nova ao sair de somente confirmação',async()=>{
 await act(async()=>root.render(<FormularioContato empresaId="A" versao={1} fase="inicial" somenteConfirmacao/>))
 expect(host.querySelector('form')).toBeNull()
 await act(async()=>root.render(<FormularioContato empresaId="A" versao={2} fase="inicial"/>))
 gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:false,leituraDestino:{ok:true,destino:{tipo:'permanecer'}}})
 await escolher();await enviar()
 expect(gravar.mock.calls[0][1].get('versao')).toBe('2')
})

test.each([true,false])('nova versão de props preserva snapshot anterior quando envio pendente ou editor já aberto (%s)',async(pendente)=>{
 const valor={...rascunhoInicial(false),tipo:'nao_atendeu',nota:'Original'}
 if(pendente)sessionStorage.setItem('crm:contato:v1:A',JSON.stringify({valor,envio:{chave:'original',versao:1,valor}}))
 await act(async()=>root.render(<FormularioContato empresaId="A" versao={1} fase="inicial" somenteConfirmacao={pendente}/>))
 await act(async()=>root.render(<FormularioContato empresaId="A" versao={2} fase="inicial"/>))
 gravar.mockResolvedValueOnce({ok:true,erro:null,repetida:pendente,leituraDestino:{ok:true,destino:{tipo:'permanecer'}}})
 if(!pendente)await escolher()
 await enviar()
 expect(gravar.mock.calls[0][1].get('versao')).toBe('1')
 if(pendente){
  expect(gravar.mock.calls[0][1].get('chave')).toBe('original')
  expect(gravar.mock.calls[0][1].get('nota')).toBe('Original')
 }
})


test('rodapé contextual salva atendimento e Cancelar delega à guarda sem limpar o rascunho', async () => {
  const cancelar = vi.fn()
  await act(async () => root.render(<FormularioContato empresaId="A" versao={2} fase="inicial" onCancel={cancelar} rotuloSalvar="Salvar atendimento" />))
  await nota('Preservar ao cancelar')
  expect(host.querySelector('button[type=submit]')?.textContent).toBe('Salvar atendimento')
  expect(host.textContent).not.toContain('Descartar anotações')
  const botao = [...host.querySelectorAll('button')].find(b => b.textContent === 'Cancelar')!
  await act(async () => botao.click())
  expect(cancelar).toHaveBeenCalledOnce()
  expect(gravar).not.toHaveBeenCalled()
  expect(sessionStorage.getItem('crm:contato:v1:A')).toContain('Preservar ao cancelar')
})

test('rodapé contextual bloqueia Cancelar durante transmissão', async () => {
  let resolver!: (r: {ok:true;erro:null}) => void
  gravar.mockReturnValue(new Promise(r => { resolver = r }))
  await act(async () => root.render(<FormularioContato empresaId="A" versao={2} fase="inicial" onCancel={vi.fn()} rotuloSalvar="Salvar atendimento" />))
  await escolher();await enviar()
  expect([...host.querySelectorAll('button')].find(b => b.textContent === 'Cancelar')?.disabled).toBe(true)
  await act(async () => resolver({ok:true,erro:null}))
})
