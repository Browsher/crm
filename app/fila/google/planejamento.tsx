'use client'

import { BotaoLink } from '@/src/components/ui/botao-link'
import { RegiaoPendente } from '@/src/components/ui/regiao-pendente'
import { useActionState, useState } from 'react'
import { Button } from '@/src/components/ui/button'
import { Alert } from '@/src/components/ui/alert'
import { Badge } from '@/src/components/ui/badge'
import { Input } from '@/src/components/ui/input'
import { NativeSelect } from '@/src/components/ui/native-select'
import { type PlanoGoogle, type PlanoEntrada } from '@/src/features/google/tipos'
import { normalizarCriterios, criteriosVazios } from '@/src/lib/google/criterios'
import { aplicarSugestaoAoPlano } from '@/src/lib/google/assistente-ia'
import { AssistenteIaGoogle } from './assistente-ia'
import { salvarSemanaAcao, type EstadoPlano } from './acoes'
import { DialogoCriterios } from './criterios'
import { EspelharPlanejamento } from './espelhar'
import { SincronizarPlanejamento } from './sincronizar'
import { useGuardaEdicao, type Edicao } from './guarda-edicao'
import styles from './google.module.css'

const ufs = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')
const diaDaSemana = (dia: string) => new Intl.DateTimeFormat('pt-BR', { weekday: 'long', timeZone: 'UTC' }).format(new Date(dia + 'T12:00:00Z'))
const dataCurta = (dia: string) => new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }).format(new Date(dia + 'T12:00:00Z'))
function entrada(dia: string, plano?: PlanoGoogle): PlanoEntrada {
  const criterios = normalizarCriterios(plano?.criterios)
  return { dia, nicho: plano?.nicho ?? '', bairro: plano?.bairro ?? '', cidade: plano?.cidade ?? '', uf: plano?.uf ?? '', criterios: criterios.ok ? criterios.valor : criteriosVazios() }
}
export function PlanejamentoSemanal({ dias, planos, hoje, historico = [], assistenteIaDisponivel = false }: { dias: string[]; planos: PlanoGoogle[]; hoje: string; rotinaIniciada?: boolean; historico?: PlanoGoogle[]; assistenteIaDisponivel?: boolean }) {
  const [editando, setEditando] = useState(false)
  const [rascunho, setRascunho] = useState<PlanoEntrada[]>([])
  const [baseline, setBaseline] = useState('')
  const [dialogo, setDialogo] = useState<Edicao | null>(null)
  const [incerto, setIncerto] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [conferido, setConferido] = useState(false)
  const [estado, acao, pendente] = useActionState(async (anterior: EstadoPlano, form: FormData) => {
    setTentou(true)
    setConferido(false)
    try {
      const r = await salvarSemanaAcao(anterior, form)
      if (r.salvo) setEditando(false)
      return r
    } catch {
      setIncerto(true)
      return { erro: 'Não foi possível confirmar o envio. Confira o planejamento antes de tentar novamente.', salvo: false }
    }
  }, { erro: null, salvo: false })
  const diasEditaveis = JSON.stringify(rascunho.filter(p => p.dia > hoje))
  const { pedir, confirmacao } = useGuardaEdicao(editando ? {
    alterado: incerto || diasEditaveis !== baseline,
    pendente,
    fechar: () => {
      setEditando(false)
      setRascunho([])
      setTentou(false)
    },
  } : null, dialogo)

  function abrirEdicao() {
    const atual = dias.map(dia => entrada(dia, planos.find(p => p.dia === dia)))
    setRascunho(atual)
    setBaseline(JSON.stringify(atual.filter(p => p.dia > hoje)))
    setTentou(false)
    setIncerto(false)
    setEditando(true)
  }
  const mover = (n: number) => { const d = new Date(dias[0] + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return '/fila/google?semana=' + d.toISOString().slice(0, 10) }
  const alterar = (dia: string, campos: Partial<PlanoEntrada>) => setRascunho(anteriores => anteriores.map(p => p.dia === dia ? { ...p, ...campos } : p))
  const temFuturo = dias.some(d => d > hoje)
  return <RegiaoPendente className={styles.regiao}><section className={styles.semana}>
    <div className={styles.cabecalhoSemana}><div><h2 className={styles.tituloSecao}>Planejamento da semana</h2><p className={styles.ajuda}>{dataCurta(dias[0])} a {dataCurta(dias.at(-1)!)}. Sem bairro, a busca cobre a cidade inteira.</p></div>
      <div className={styles.acoes}>
        {!editando && <><BotaoLink href={mover(-7)} variant="outline">Semana anterior</BotaoLink><BotaoLink href={mover(7)} variant="outline">Próxima semana</BotaoLink></>}
        <EspelharPlanejamento dias={dias} hoje={hoje} historico={historico} disabled={editando || !historico.length} informarEdicao={setDialogo} pedirFechar={() => pedir('dialogo')} />
        {!editando && <Button type="button" disabled={!temFuturo} onClick={abrirEdicao}>Editar planejamento</Button>}
      </div>
    </div>
    <form action={acao}>
      <input type="hidden" name="dias" value={diasEditaveis} />
      <div className={styles.tabelaRolagem}><table className={styles.tabelaSemana}><caption className="sr-only">Planejamento semanal das buscas no Google</caption><thead><tr><th>Dia</th><th>Nicho</th><th>Bairro</th><th>Cidade / UF</th><th>Grupo de destino</th></tr></thead><tbody>
        {dias.map(dia => {
          const plano = planos.find(p => p.dia === dia)
          const p = editando ? rascunho.find(r => r.dia === dia)! : entrada(dia, plano)
          const editavel = editando && dia > hoje
          const rotulo = diaDaSemana(dia) + ', ' + dataCurta(dia)
          return <tr key={dia} data-hoje={dia === hoje ? true : undefined}><th scope="row"><span className={styles.data}>{diaDaSemana(dia)}<time dateTime={dia}>{dataCurta(dia)}</time>{dia === hoje && <Badge>Hoje</Badge>}</span></th>
            <td><div className={styles.nichoCelula}>
              {editavel ? <Input aria-label={'Nicho de ' + rotulo} name={'nicho-' + dia} maxLength={100} value={p.nicho} onChange={e => alterar(dia, { nicho: e.target.value })} disabled={pendente} /> : <span>{p.nicho || <span className={styles.ajuda}>Não definido</span>}</span>}
              {(editavel || p.nicho) && <DialogoCriterios dia={dia} valor={p.criterios ?? criteriosVazios()} leitura={!editavel || pendente} informarEdicao={setDialogo} pedirFechar={() => pedir('dialogo')} onAplicar={criterios => alterar(dia, { criterios })} />}
              {editavel && <AssistenteIaGoogle dia={dia} disponivel={assistenteIaDisponivel} bloqueado={pendente} informarEdicao={setDialogo} pedirFechar={() => pedir('dialogo')}
                regioesAtuais={p.uf || p.cidade || p.bairro ? [{ estado: p.uf, cidade: p.cidade, bairros: p.bairro ? [p.bairro] : [] }] : []}
                aoAplicar={(sugestao, regioes) => alterar(dia, aplicarSugestaoAoPlano(p, sugestao, regioes))} />}
            </div></td>
            <td>{editavel ? <Input aria-label={'Bairro de ' + rotulo} name={'bairro-' + dia} maxLength={100} value={p.bairro} onChange={e => alterar(dia, { bairro: e.target.value })} disabled={pendente} /> : p.nicho ? p.bairro || 'Cidade inteira' : 'Não definido'}</td>
            <td>{editavel ? <div className={styles.cidadeUf}><Input aria-label={'Cidade de ' + rotulo} name={'cidade-' + dia} maxLength={100} value={p.cidade} onChange={e => alterar(dia, { cidade: e.target.value })} disabled={pendente} /><NativeSelect aria-label={'UF de ' + rotulo} name={'uf-' + dia} value={p.uf} onChange={e => alterar(dia, { uf: e.target.value })} disabled={pendente}><option value="">UF</option>{ufs.map(uf => <option key={uf}>{uf}</option>)}</NativeSelect></div> : p.cidade ? p.cidade + ' / ' + p.uf : 'Não definido'}</td>
            <td>{p.nicho && p.cidade && p.uf ? p.nicho + ' · ' + (p.bairro || p.cidade) + ' / ' + p.uf : <span className={styles.ajuda}>Montado automaticamente</span>}
              {plano?.execucao_revisao && plano.execucao_revisao !== plano.revisao && <Alert role="note" variant="warning" className={styles.avisoRevisao}>A busca iniciada usa o planejamento anterior.</Alert>}</td>
          </tr>
        })}
      </tbody></table></div>
      {editando && <div className={styles.rodapeSemana}><p className={styles.ajuda}>Hoje e dias anteriores ficam bloqueados. Um dia vazio não gera busca.</p><div className={styles.acoes}><Button type="button" variant="outline" disabled={pendente} onClick={() => pedir('semana')}>{incerto ? 'Fechar' : 'Cancelar'}</Button><Button type="submit" disabled={pendente || incerto}>{pendente ? 'Salvando…' : 'Salvar planejamento'}</Button></div></div>}
      {tentou && estado.erro && <Alert variant="danger">{estado.erro}</Alert>}
      {tentou && estado.salvo && <Alert role="status" variant={estado.sincronizacao === 'pendente' ? 'warning' : 'success'}>{estado.aviso ?? 'Planejamento salvo.'}</Alert>}
    </form>
    {planos.filter(p => p.dia > hoje && p.sincronizado === false).map(p => <Alert key={p.id} role="note" variant="warning" className={styles.pendenciaPlanilha}>
      <div><strong>Planilha pendente · {dataCurta(p.dia)}</strong><p className={styles.ajuda}>{p.sincronizacao_erro || 'O planejamento está salvo no CRM. Confira a sincronização antes da coleta.'}</p></div>
      <SincronizarPlanejamento pedido={p.id} onSucesso={() => setConferido(true)} />
    </Alert>)}
    {conferido && <Alert role="status" variant="success">Sincronizado com a planilha.</Alert>}
    {confirmacao}
  </section></RegiaoPendente>
}
