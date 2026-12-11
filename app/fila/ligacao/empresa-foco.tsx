'use client'
import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Badge } from '@/src/components/ui/badge'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { Button } from '@/src/components/ui/button'
import { Dialog } from '@/src/components/ui/dialog'
import { DadosEmpresaPainel } from '@/src/components/crm/empresa-dialogo'
import { PainelSobrepostoCrm } from '@/src/components/crm/painel-lateral'
import { TelefonesEmpresa } from '@/src/components/crm/telefones-empresa'
import { LinhaDoTempo } from '@/src/features/contato/linha-do-tempo'
import type { Contato, MarcacaoTelefone } from '@/src/features/contato/historico'
import type { CanalContato } from '@/src/lib/atendimento'
import { dataEmpresa } from '@/src/lib/empresa-visual'
import type { EmpresaLigacao } from '@/src/lib/modo-ligacao'
import { linkTelefone, type LinkTelefone, type MotivoRisco } from '@/src/lib/telefone'
import type { TelefonesLigacao } from './acoes'
import styles from './ligacao.module.css'

const ORIGENS: Record<string, string> = { google: 'Google', banco: 'Banco', legado: 'Legado' }
const PORTES: Record<string, string> = { MEI: 'MEI', ME: 'Microempresa (ME)', EPP: 'Pequeno porte (EPP)', DEMAIS: 'Demais portes' }

// Com envio pendente, Sair vira botão desativado: um link não tem estado desativado.
// O motivo fica junto do Pular, em EmpresaFoco, e os dois apontam para ele.
export function CabecalhoLigacao({ rotuloFiltros, feitas, total, hrefSair, sairBloqueado, idMotivoBloqueio }: {
  rotuloFiltros: string; feitas: number; total: number; hrefSair: string; sairBloqueado: boolean; idMotivoBloqueio: string
}) {
  return <header className={styles.cabecalho}>
    <div className={styles.titulo}><h1>Modo ligação</h1><p>{rotuloFiltros}</p></div>
    <div className={styles.progresso}>
      <progress max={Math.max(total, 1)} value={feitas} aria-label="Progresso da rodada" />
      <span>{feitas} de {total}</span>
    </div>
    {sairBloqueado
      ? <Button type="button" variant="outline" disabled aria-describedby={idMotivoBloqueio}>Sair</Button>
      : <BotaoLink href={hrefSair} variant="outline">Sair</BotaoLink>}
  </header>
}

type Props = {
  empresa: EmpresaLigacao
  // Depois de Registrar ou Pular: o foco vai para o nome da nova empresa, para o teclado
  // seguir dali e o leitor de tela anunciar a troca. Ao abrir a página, o foco fica onde está.
  focarTitulo: boolean
  // null enquanto a leitura não volta; falha de leitura chega como lista vazia.
  historico: Contato[] | null
  marcacoes: MarcacaoTelefone[]
  // Os telefones de agora, lidos com o histórico. Até a leitura voltar, valem os da rodada.
  telefonesAgora: TelefonesLigacao | null
  // Ligar e WhatsApp, os grandes e os do Outro número, dizem ao formulário o número e o canal.
  aoUsar: (telefone: string, canal: CanalContato) => void
  marcacao: { marcar: (telefone: string, motivo: MotivoRisco) => Promise<boolean>; desmarcar: (telefone: string) => Promise<boolean> }
  formulario: ReactNode
  aoPular: () => void
  // Com envio pendente o formulário mostra Confirmar envio anterior, e só depois a rodada anda.
  pularBloqueado: boolean
  idMotivoBloqueio: string
}

// Só apresentação. A rodada, o cabeçalho e o aviso de destino ficam em modo.tsx.
export function EmpresaFoco({ empresa, focarTitulo, historico, marcacoes, telefonesAgora, aoUsar, marcacao, formulario, aoPular, pularBloqueado, idMotivoBloqueio }: Props) {
  const ids = useId()
  const [outrosAbertos, setOutrosAbertos] = useState(false)
  const [painel, setPainel] = useState<'historico' | 'ficha' | null>(null)
  const botaoHistorico = useRef<HTMLButtonElement>(null)
  const botaoFicha = useRef<HTMLButtonElement>(null)
  const titulo = useRef<HTMLHeadingElement>(null)
  // Cada empresa monta de novo pela chave em modo.tsx; focarTitulo só passa a true em
  // Registrar ou Pular, no mesmo lote que desmonta a empresa anterior.
  useLayoutEffect(() => { if (focarTitulo) titulo.current?.focus() }, [focarTitulo])
  const telefones = telefonesAgora?.lista ?? empresa.telefones ?? []
  const whatsappConfirmado = telefonesAgora ? telefonesAgora.whatsappConfirmado : empresa.whatsappConfirmado
  const riscados = telefonesAgora?.riscados ?? []
  const numeros = telefones.map(linkTelefone).filter((n): n is LinkTelefone => n !== null)
    .filter((n, i, todos) => todos.findIndex(o => o.digitos === n.digitos) === i)
  const principal = numeros[0]
  const local = [empresa.bairro, [empresa.cidade, empresa.uf].filter(Boolean).join('/')].filter(Boolean).join(', ')
  const descricao = [empresa.nichos.join(', '), local].filter(Boolean).join(' · ')
  // Marcações de número também são linhas do histórico, mas não contam como contato.
  const linhas = historico === null ? null : historico.length + marcacoes.length
  const semHistorico = linhas === 0
  const verFicha = <Button ref={botaoFicha} type="button" variant="outline" size="lg" onClick={() => setPainel('ficha')}>Ver ficha</Button>

  return <>
    <div className={styles.corpo}>
      <section className={styles.principal} aria-labelledby={ids + '-nome'}>
        <Badge variant="success" className={styles.etiqueta}>A contatar</Badge>
        <h2 ref={titulo} id={ids + '-nome'} tabIndex={-1} className={styles.nome}>{empresa.nome}</h2>
        {descricao && <p className={styles.descricao}>{descricao}</p>}
        <div className={styles.telefone}>
          {principal
            ? <>
              <p className={styles.rotuloTelefone}>{empresa.contatoNome ? `Falar com ${empresa.contatoNome}` : 'Telefone principal'}</p>
              <p className={styles.numero}>{principal.texto}</p>
              <Button asChild size="lg" className={styles.ligar}><a href={principal.tel} onClick={() => aoUsar(principal.digitos, 'ligacao')}>Ligar</a></Button>
              <div className={styles.acoesMenores}>
                <Button asChild variant="outline" size="lg"><a href={principal.whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => aoUsar(principal.digitos, 'whatsapp')}>WhatsApp</a></Button>
                {numeros.length > 1 && <Button type="button" variant="outline" size="lg" aria-expanded={outrosAbertos} aria-controls={ids + '-outros'} onClick={() => setOutrosAbertos(!outrosAbertos)}>Outro número ({numeros.length - 1})</Button>}
                {verFicha}
              </div>
              {outrosAbertos && <div id={ids + '-outros'} className={styles.outros}>
                <TelefonesEmpresa telefones={telefones} contatoNome={empresa.contatoNome} whatsappConfirmado={whatsappConfirmado} variante="completa"
                  riscados={riscados} tentativasPorNumero={telefonesAgora?.tentativasPorNumero} aoUsar={aoUsar} marcacao={marcacao} />
              </div>}
            </>
            : <>
              {empresa.contatoNome && <p className={styles.rotuloTelefone}>Falar com {empresa.contatoNome}</p>}
              {riscados.length > 0
                ? <TelefonesEmpresa telefones={[]} variante="completa" riscados={riscados} marcacao={marcacao} />
                : <p className={styles.semTelefone}>Sem telefone cadastrado</p>}
              <div className={styles.acoesMenores}>{verFicha}</div>
            </>}
        </div>
        <div className={styles.registro}>
          <p className={styles.dicaTeclas}>Atalhos do teclado: 1 a 4</p>
          {formulario}
          <Button type="button" variant="ghost" size="lg" className={styles.pular} disabled={pularBloqueado}
            aria-describedby={pularBloqueado ? idMotivoBloqueio : undefined} onClick={aoPular}>Pular esta empresa</Button>
          {pularBloqueado && <p id={idMotivoBloqueio} className={styles.motivoBloqueio}>Confirme o envio anterior para pular ou sair.</p>}
        </div>
      </section>
      <section className={styles.sobre} aria-labelledby={ids + '-sobre'}>
        <h2 id={ids + '-sobre'}>Sobre a empresa</h2>
        <dl className={styles.dados}>
          <div><dt>Origem</dt><dd>{empresa.origens.map(o => ORIGENS[o] ?? o).join(', ') || 'Não informado'}</dd></div>
          <div><dt>Entrou em</dt><dd>{dataEmpresa(empresa.recebidaEm ?? null)}</dd></div>
          <div><dt>Porte</dt><dd>{(empresa.porte && PORTES[empresa.porte]) || 'Não informado'}</dd></div>
          <div><dt>Abertura</dt><dd>{empresa.abertura?.slice(0, 4) || 'Não informado'}</dd></div>
        </dl>
        <Button ref={botaoHistorico} type="button" variant="outline" size="lg" disabled={!linhas}
          aria-describedby={semHistorico ? ids + '-sem-historico' : undefined} onClick={() => setPainel('historico')}>
          {linhas ? `Ver histórico (${linhas})` : 'Ver histórico'}
        </Button>
        {semHistorico && <p id={ids + '-sem-historico'} className={styles.semHistorico}>Nenhum contato registrado ainda</p>}
      </section>
    </div>
    {painel === 'historico' && historico && <Dialog open>
      <PainelSobrepostoCrm titulo="Histórico" descricao={empresa.nome} aoFechar={() => setPainel(null)}
        onCloseAutoFocus={evento => { evento.preventDefault(); botaoHistorico.current?.focus({ preventScroll: true }) }}>
        <LinhaDoTempo contatos={historico} marcacoes={marcacoes} />
      </PainelSobrepostoCrm>
    </Dialog>}
    {painel === 'ficha' && <DadosEmpresaPainel referencia={{ tipo: 'cadastro', empresaId: empresa.id }}
      aoFechar={() => { setPainel(null); botaoFicha.current?.focus({ preventScroll: true }) }} />}
  </>
}
