import { BotaoLink } from '@/src/components/ui/botao-link'
import { RegiaoPendente } from '@/src/components/ui/regiao-pendente'
import { Alert } from '@/src/components/ui/alert'
import { Badge } from '@/src/components/ui/badge'
import { EstadoVazio } from '@/src/components/crm/estado-vazio'
import { Card } from '@/src/components/ui/card'
import { Button } from '@/src/components/ui/button'
import { LinkFichaEmpresa } from '@/app/empresas/[id]/link-ficha'
import { ESTADOS_GOOGLE, type PlanoGoogle, type ResultadoGoogle, type ExecucaoGoogle, type LoteGoogle } from '@/src/features/google/tipos'
import { normalizarCriterios } from '@/src/lib/google/criterios'
import { ProspectarGoogle } from './prospectar'
import { AtendimentoNaLista } from '../atendimento/na-lista'
import { lerAtendimentoDaListaAcao } from '../atendimento/leitura-acao'
import type { ResumoEmpresa } from '@/src/lib/empresa-visual'
import styles from './google.module.css'

export function DetalheEntrega({ plano, resultados, recibo, execucao = null, lotes = [], gestor = false, empresas = [], pagina = 1, temProxima = false, semana, navegacaoGestor }: {
  plano: PlanoGoogle
  resultados: ResultadoGoogle[]
  recibo: Record<string, unknown> | null
  execucao?: ExecucaoGoogle | null
  lotes?: LoteGoogle[]
  gestor?: boolean
  contexto?: string | null
  empresas?: ResumoEmpresa[]
  pagina?: number
  temProxima?: boolean
  semana?: string
  navegacaoGestor?: {
    enderecoPagina: (pagina: number) => string
    enderecoFicha: (id: string) => string
    vazio: { rotulo: string; href: string }
  }
}) {
  const caminho = gestor ? '/empresas/google' : '/fila/google'
  const semanaExibida = !gestor && semana ? semana : plano.dia
  const navegacao = gestor ? navegacaoGestor : undefined
  const enderecoPagina = (n: number) => {
    if (navegacao) return navegacao.enderecoPagina(n)
    const params = new URLSearchParams(!gestor && semana ? { semana, pagina: String(n) } : { pagina: String(n) })
    return `${caminho}/${plano.id}?${params}`
  }
  const texto = (v: unknown) => typeof v === 'string' ? v : ''
  const estados = { entregue: 'Entregue', repetida: 'Já entregue', indisponivel: 'Com outro responsável', pendente: 'A conferir', conflito: 'Identidade em conflito' }
  const usado = execucao?.snapshot ?? plano.snapshot ?? plano
  const criterios = normalizarCriterios(usado.criterios)
  const nomes: Record<string,string> = {termos:'Termos adicionais',produtos:'Produtos de interesse',tipos:'Tipo de negócio',atendimento:'Forma de atendimento',excluir:'Negócios e termos a evitar',situacao:'Situação no Google',site:'Site próprio',email:'E-mail comercial publicado',telefone:'Tipo de contato',nota:'Nota mínima',avaliacoes:'Mínimo de avaliações',prioridades:'O que priorizar',observacoes:'Outras orientações'}
  const opcoes: Record<string,string> = {varejista:'Varejista',atacadista:'Atacadista',distribuidor:'Distribuidor',fabricante:'Fabricante',priorizar_fisica:'Priorizar loja física',fisica:'Somente loja física',online:'Somente online',ambos:'Loja física e online',priorizar_funcionamento:'Priorizar em funcionamento',funcionamento:'Somente em funcionamento',excluir_encerradas:'Excluir encerradas permanentemente',excluir_fechadas:'Excluir fechadas temporária ou permanentemente',com:'Com',sem:'Sem',whatsapp:'WhatsApp',fixo:'Telefone fixo'}
  const campos = criterios.ok ? Object.entries(criterios.valor).filter(([,v]) => Array.isArray(v) ? v.length > 0 : v !== '' && v !== null) : []
  const valorCriterio = (v: unknown): string => Array.isArray(v) ? v.map(x=>opcoes[String(x)]??String(x)).join(' ou ') : typeof v === 'number' ? new Intl.NumberFormat('pt-BR').format(v) : opcoes[String(v)]??String(v)
  const motivos: Record<string,string> = {meta_atingida:'Meta de 50 empresas atingida',limite_lotes:'Limite de 3 lotes atingido',sem_novidades:'Nenhuma empresa nova encontrada',sem_resultados:'Busca sem resultados',vendedor_inativo:'Vendedor indisponível'}
  const envolverEmpresas = (conteudo: React.ReactNode) => gestor ? conteudo :
    <AtendimentoNaLista key={`${plano.id}:${pagina}:${semanaExibida}`}
      carregarAcao={lerAtendimentoDaListaAcao.bind(null, { tipo: 'google', pedidoId: plano.id, pagina })}>{conteudo}</AtendimentoNaLista>
  return <RegiaoPendente className={styles.regiao}>
    <Card className={styles.painel}><h2>Histórico da coleta</h2><dl className={styles.resumo}>
      <div><dt>Solicitado por</dt><dd>{plano.vendedor}</dd></div><div><dt>Dia planejado</dt><dd>{plano.dia.split('-').reverse().join('/')}</dd></div>
      <div><dt>Critérios usados</dt><dd>{usado.nicho}, {usado.bairro || 'cidade inteira'}, {usado.cidade}/{usado.uf}</dd></div>
      <div><dt>Situação</dt><dd>{ESTADOS_GOOGLE[plano.estado]}</dd></div><div><dt>Empresas entregues</dt><dd>{plano.entregues} de até 50</dd></div>
      <div><dt>Utilização</dt><dd>{plano.trabalhadas} com atendimento, {Math.max(0, plano.entregues - plano.trabalhadas)} sem atendimento</dd></div>
      {execucao && <><div><dt>Rodadas</dt><dd>{execucao.lotes_reservados} de até 3</dd></div><div><dt>Candidatas analisadas</dt><dd>{execucao.analisadas} de até 150</dd></div><div><dt>Encerramento</dt><dd>{execucao.motivo_parada ? motivos[execucao.motivo_parada] ?? execucao.motivo_parada : 'Em andamento'}</dd></div></>}
    </dl><p className={styles.ajuda}>Utilização considera atendimento registrado pelo destinatário após a entrega. Abrir a ficha não conta como atendimento.</p>
      {campos.length > 0 ? <details><summary className={styles.botaoResumo}>Ver critérios desta busca</summary><dl className={styles.resumo}>{campos.map(([k,v])=><div key={k}><dt>{nomes[k]}</dt><dd>{valorCriterio(v)}</dd></div>)}</dl></details> : <p className={styles.ajuda}>{recibo?.validacao_conferida === true ? 'Entrega legada, com validação de contatos do fluxo anterior.' : 'Entrega direta, sem critérios extras ou validação obrigatória de WhatsApp.'}</p>}
      {plano.motivo && <Alert role={plano.estado === 'falhou' ? 'alert' : 'note'} variant={plano.estado === 'falhou' ? 'danger' : 'default'}>{plano.motivo}</Alert>}
      {gestor && recibo && <div className={styles.acoes}>{['arquivo_original_id', 'arquivo_final_id'].map((campo, i) => typeof recibo[campo] === 'string' && <Button asChild variant="outline" key={campo}><a href={`https://drive.google.com/file/d/${encodeURIComponent(String(recibo[campo]))}/view`} target="_blank" rel="noreferrer">{i === 0 ? 'Arquivo original' : 'Arquivo validado'}</a></Button>)}</div>}
    </Card>
    {gestor && lotes.length > 0 && <Card className={styles.painel}><h2>Rodadas e comprovantes</h2>{lotes.map(l => <div key={l.id}><h3>Rodada {l.ordinal}</h3><p>{l.analisadas} candidatas, {l.resposta?.entregues ?? 0} empresas entregues. {l.concluido_em ? 'Concluída.' : 'Aguardando confirmação.'}</p>{l.recibo && <><div className={styles.acoes}>{['arquivo_original_id','arquivo_resultado_id'].map((k,i) => typeof l.recibo?.[k] === 'string' && <Button key={k} asChild variant="outline"><a href={'https://drive.google.com/file/d/'+encodeURIComponent(String(l.recibo[k]))+'/view'} target="_blank" rel="noreferrer">{i===0?'Arquivo original':'Resultado da rodada'}</a></Button>)}</div><details><summary className={styles.botaoResumo}>Conferir critérios e evidências</summary><pre className={styles.dadosBrutos}>{JSON.stringify({criterios:usado.criterios,evidencias:l.recibo.evidencias},null,2)}</pre></details></>}</div>)}</Card>}
    {envolverEmpresas(<section aria-label="Empresas da coleta" className={styles.entregas}>
      {!resultados.length && <EstadoVazio titulo="Nenhuma empresa liberada nesta entrega" descricao="Acompanhe o estado da coleta. Resultados pendentes ou já destinados ficam disponíveis ao gestor." acao={{ ...(navegacao?.vazio ?? { rotulo: 'Ver planejamento', href: `${caminho}?semana=${semanaExibida}` }), variante: 'outline' }} />}
      {resultados.map(r => !gestor && empresas.find(e => e.id === r.empresa_id) ? <ProspectarGoogle key={r.id} empresa={empresas.find(e => e.id === r.empresa_id)!} /> : <Card className={styles.empresa} key={r.id}>
        <div><Badge variant={r.situacao === 'entregue' ? 'success' : r.situacao === 'conflito' ? 'warning' : 'default'}>{estados[r.situacao]}</Badge><h2>{texto(r.dados.nome_fantasia) || texto(r.dados.razao_social) || 'Empresa sem nome confirmado'}</h2>
          <p>{texto(r.dados.endereco) || 'Endereço não informado pela origem'}</p></div>
        <dl className={styles.resumo}><div><dt>Telefone</dt><dd>{texto(r.dados.telefone) || 'Sem telefone informado'}</dd></div><div><dt>Verificação do contato</dt><dd>{(r.canais_verificados ?? []).includes('whatsapp') || (!r.lote_id && r.dados.validado === true) ? 'WhatsApp confirmado' : (r.canais_verificados ?? []).includes('fixo') ? 'Formato de telefone fixo conferido' : 'Não verificado'}</dd></div><div><dt>CNPJ</dt><dd>{texto(r.dados.cnpj) || 'Não informado'}</dd></div>
          <div><dt>Email</dt><dd>{texto(r.dados.email) || 'Não informado'}</dd></div><div><dt>Atendimento após entrega</dt><dd>{r.trabalhada ? 'Registrado' : 'Sem atendimento registrado'}</dd></div></dl>
        {r.motivo && <p className={styles.ajuda}>{r.motivo}</p>}
        <div className={styles.acoes}>{gestor && r.empresa_id ? <Button asChild variant="outline"><LinkFichaEmpresa href={navegacao?.enderecoFicha(r.empresa_id) ?? `/empresas/${r.empresa_id}`}>Ver ficha e histórico</LinkFichaEmpresa></Button>
          : null}</div>
        {gestor && <details><summary className={styles.botaoResumo}>Conferir dados da origem</summary><pre className={styles.dadosBrutos}>{JSON.stringify(r.dados, null, 2)}</pre></details>}
      </Card>)}
    </section>)}
    {(pagina > 1 || temProxima) && <nav className={styles.acoes} aria-label="Páginas das empresas da coleta">
      {pagina > 1 && <BotaoLink href={enderecoPagina(pagina - 1)} variant="outline">Página anterior</BotaoLink>}
      <span>Página {pagina}</span>
      {temProxima && <BotaoLink href={enderecoPagina(pagina + 1)} variant="outline">Próxima página</BotaoLink>}
    </nav>}
  </RegiaoPendente>
}
