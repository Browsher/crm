import { BotaoLink } from '@/src/components/ui/botao-link'
import { RegiaoPendente } from '@/src/components/ui/regiao-pendente'
import { exigir } from '@/src/server/autenticacao/guarda'
import { repositorioGoogle } from '@/src/features/google/repositorio'
import { hojeEmSaoPaulo, semanaDe } from '@/src/features/google/regras'
import { assistenteIaDisponivel } from '@/src/server/assistente-ia'
import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'
import { Alert } from '@/src/components/ui/alert'
import { Card } from '@/src/components/ui/card'
import { PlanejamentoSemanal } from './planejamento'
import { ListaEntregas, NavegacaoSemana } from './entregas'
import styles from './google.module.css'

export default async function PaginaGoogle({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const eu = await exigir('vendedor')
  const params = await searchParams
  const hoje = hojeEmSaoPaulo()
  const dias = semanaDe(typeof params.semana === 'string' ? params.semana : hoje)
  if (!dias) return <main className={styles.pagina}><h1>Semana inválida</h1><BotaoLink href="/fila/google">Ver planejamento</BotaoLink></main>
  const repo = repositorioGoogle(eu.usuarioId)
  const [planos, agentes, historico] = await Promise.all([repo.semana(dias[0], dias[4]), repo.agentes(), repo.historicoPlanejamento()])
  const entregas = params.aba === 'entregas'
  const planejamento = '/fila/google?semana=' + dias[0]
  return <main className={styles.pagina}>
    <CabecalhoPagina titulo="Buscas no Google" descricao="Planeje as buscas por nicho e região e acompanhe as entregas." acoes={<>
      <BotaoLink href="/fila" variant="outline">Voltar às opções</BotaoLink>
      {!entregas && <BotaoLink href={planejamento + '&aba=entregas'} variant="outline">Empresas recebidas</BotaoLink>}
    </>} />
    {process.env.CRM_E2E === '1' && <Alert variant="warning" role="note">Prévia com dados fictícios. Nenhuma coleta real foi disparada.</Alert>}
    {agentes[0]?.pausado && <Alert role="status" variant="warning">Novas buscas pausadas pelo gestor. A execução iniciada pode concluir.</Alert>}
    {entregas ? <><RegiaoPendente className={styles.regiao}><NavegacaoSemana inicio={dias[0]} fim={dias[4]} caminho="/fila/google" parametros={{ aba: 'entregas' }} /><ListaEntregas planos={planos} semana={dias[0]} /></RegiaoPendente><BotaoLink href={planejamento} variant="outline">Voltar ao planejamento</BotaoLink></>
      : <PlanejamentoSemanal key={dias[0]} dias={dias} planos={planos} hoje={hoje} historico={historico} assistenteIaDisponivel={assistenteIaDisponivel('google')} />}
    <Card className={styles.orientacao}><div><strong>Suas buscas, suas empresas</strong><p>Às 17h o agente prepara o próximo dia útil. Na sexta, prepara segunda-feira. Até 50 empresas entregues, com no máximo 3 lotes de 50 candidatas.</p><p className={styles.ajuda}>Sem critérios extras, a entrega é direta. Dia não definido fica sem coleta.</p></div>
      <BotaoLink href="/fila/localizar?origem=google" variant="outline">Consultar empresas do Google</BotaoLink></Card>
  </main>
}
