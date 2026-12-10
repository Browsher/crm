import { dataCivilSaoPaulo, horaCivilSaoPaulo } from '@/src/lib/agenda-periodos'
import Link from 'next/link'
import { lerAgendaAtendimento } from '@/src/server/atendimento/consulta'
import type { EmpresaComigo } from '@/src/lib/agenda-atendimento'
import { textoDoMotivo } from '@/src/features/fila/mensagens'
import { exigir } from '@/src/server/autenticacao/guarda'
import { agendaDoDia, filtrarAgenda, lerFiltrosMeuDia } from './agenda'
import { FiltrosForm } from './filtros-form'
import { PainelMeuDia, type LinhaMeuDia } from './painel'
import styles from './meu-dia.module.css'
import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function PaginaMeuDia({ searchParams }: Props) {
  const eu = await exigir('vendedor')
  const agora = new Date()
  const hoje = dataCivilSaoPaulo(agora)
  const [r, params] = await Promise.all([lerAgendaAtendimento(eu.usuarioId, hoje, horaCivilSaoPaulo(agora)), searchParams])
  const leitura = lerFiltrosMeuDia(params)
  const agenda = r.ok ? agendaDoDia(r.linhas) : []
  const filtradas = leitura.ok ? filtrarAgenda(agenda, leitura.filtros, hoje) : []
  // `agendaDoDia`/`filtrarAgenda` só deixam passar `atrasado`/`hoje`/`futuro` (veja o
  // type predicate de `agendaDoDia` em `app/meu-dia/agenda.ts`), mas a
  // assinatura pública das duas devolve `EmpresaComigo[]`. Reaplicar o mesmo
  // predicate aqui estreita o tipo sem cast, para `PainelMeuDia` receber
  // `LinhaMeuDia[]` de verdade. Repetido para `agenda` (a lista completa,
  // antes do filtro de nome/retorno): o painel precisa da lista, não só do
  // tamanho, para a contagem reconciliar sozinha com prop nova depois de uma
  // remoção no cliente (posse negada).
  const ehLinhaDoDia = (l: EmpresaComigo): l is LinhaMeuDia => l.situacaoRetorno === 'atrasado' || l.situacaoRetorno === 'hoje' || l.situacaoRetorno === 'futuro'
  const linhasDoDia: LinhaMeuDia[] = filtradas.filter(ehLinhaDoDia)
  const agendaDoDiaEstreita: LinhaMeuDia[] = agenda.filter(ehLinhaDoDia)

  return <main className={styles.pagina}>
    <CabecalhoPagina titulo="Meu dia" descricao="Retornos atrasados, de hoje e próximos." />
    {!r.ok ? <p role="alert">{textoDoMotivo(r.motivo)}</p> : !leitura.ok ? <div role="alert" className={styles.vazio}>
      <h2>Filtros inválidos</h2>
      <p>Os filtros informados não puderam ser aplicados.</p>
      <Link href="/meu-dia">Limpar filtros</Link>
    </div> : <>
      <FiltrosForm filtros={leitura.filtros} />
      <PainelMeuDia usuarioId={eu.usuarioId} linhas={linhasDoDia} agenda={agendaDoDiaEstreita} filtros={leitura.filtros} />
    </>}
  </main>
}
