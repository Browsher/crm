import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import Pagina from './page'
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/src/server/autenticacao/guarda',()=>({exigir:async()=>({usuarioId:'vendedor'})}))
vi.mock('@/src/features/google/regras',async importar=>({...await importar<typeof import('@/src/features/google/regras')>(),hojeEmSaoPaulo:()=> '2026-10-22'}))
vi.mock('@/src/features/google/repositorio',()=>({repositorioGoogle:()=>({semana:async()=>[],rotina:async()=>false,
  agentes:async()=>[{vendedor_id:'vendedor',nome:'Ana',pausado:false,disponivel:true,estado:null,ultimo_inicio:null}],historicoPlanejamento:async()=>[]})}))
test('planejamento padrão mostra a semana atual e destaca hoje',async()=>{
  const html=renderToStaticMarkup(await Pagina({searchParams:Promise.resolve({})}))
  expect(html).toContain('dateTime="2026-10-19"')
  expect(html).toContain('Hoje')
  expect(html).not.toContain('Leads recebidos')
  expect(html).toContain('Consultar empresas do Google')
})

test('empresas recebidas e retorno ao planejamento preservam a segunda da semana exibida', async () => {
  const semana = '2026-10-19'
  const planejamento = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({ semana }) }))
  // O BotaoLink põe o indicador de carregamento antes do rótulo, dentro do link.
  const indicador = '(?:<span data-slot="indicador-pendente"[\\s\\S]*?</span>)?'
  expect(planejamento).toMatch(new RegExp(`href="/fila/google\\?semana=2026-10-19&amp;aba=entregas"[^>]*>${indicador}Empresas recebidas</a>`))
  const historico = renderToStaticMarkup(await Pagina({ searchParams: Promise.resolve({ semana, aba: 'entregas' }) }))
  expect(historico).toMatch(new RegExp(`href="/fila/google\\?semana=2026-10-19"[^>]*>${indicador}Voltar ao planejamento</a>`))
  expect(historico).toMatch(new RegExp(`href="/fila/google\\?semana=2026-10-19"[^>]*>${indicador}Ver planejamento</a>`))
})
