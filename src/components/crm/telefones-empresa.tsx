'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { MessageCircle, Phone } from 'lucide-react'
import { Button } from '@/src/components/ui/button'
import type { CanalContato } from '@/src/lib/atendimento'
import { linkTelefone, MOTIVO_RISCO, type LinkTelefone, type MotivoRisco, type TelefoneRiscado, type TentativasNumero } from '@/src/lib/telefone'
import { dataCurta } from '@/src/lib/tentativas'
import styles from './telefones-empresa.module.css'

type Props = {
  telefones: string[]
  contatoNome?: string | null
  whatsappConfirmado?: string | null
  variante: 'compacta' | 'completa'
  // Fatia 2. Só a completa mostra riscados, situação por número e marcação.
  riscados?: TelefoneRiscado[]
  tentativasPorNumero?: Record<string, TentativasNumero>
  aoUsar?: (telefone: string, canal: CanalContato) => void
  marcacao?: { marcar: (telefone: string, motivo: MotivoRisco) => Promise<boolean>; desmarcar: (telefone: string) => Promise<boolean> }
  // Ícones (padrão) ou o formato do Meu dia: Ligar, WhatsApp e Copiar escritos, com um número à vista no card.
  botoes?: 'icone' | 'texto'
}

// No card, até dois números ficam à vista com ícones, ou um com botões escritos; os demais, atrás de "mais N".
const VISIVEIS_NA_COMPACTA = { icone: 2, texto: 1 }
const AVISO_COPIA = 'Não foi possível copiar. Selecione o número e copie manualmente.'
const AVISO_MARCACAO = 'Não foi possível marcar o número. Tente novamente.'
const MOTIVOS = Object.keys(MOTIVO_RISCO) as MotivoRisco[]
const diaMes = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' })
const dia = (iso: string) => diaMes.format(new Date(iso))

function situacao(t: TentativasNumero | undefined): string | null {
  if (!t) return null
  // ultimaEm e falouEm são datas civis de São Paulo (YYYY-MM-DD): new Date() as leria como meia-noite UTC.
  if (t.semResposta > 0) return `${t.semResposta}× sem resposta${t.ultimaEm ? ` · última ${dataCurta(t.ultimaEm)}` : ''}`
  return t.falouEm ? `falou em ${dataCurta(t.falouEm)}` : null
}

export function TelefonesEmpresa({ telefones, contatoNome, whatsappConfirmado, variante, riscados = [], tentativasPorNumero = {}, aoUsar, marcacao, botoes = 'icone' }: Props) {
  const idLista = useId()
  const [aberta, setAberta] = useState(false)
  const [aviso, setAviso] = useState('')
  const [escolhendo, setEscolhendo] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current) }, [])
  const escrito = botoes === 'texto'

  const compacta = variante === 'compacta'
  const numeros = telefones.map(linkTelefone).filter((n): n is LinkTelefone => n !== null)
    .filter((n, i, todos) => todos.findIndex(o => o.digitos === n.digitos) === i)
  const listaRiscados = compacta ? [] : riscados
    .map(r => ({ r, link: linkTelefone(r.numero) }))
    .filter((x): x is { r: TelefoneRiscado; link: LinkTelefone } => x.link !== null)
  const contato = contatoNome && <p className={styles.contato}>Contato: {contatoNome}</p>
  const marcar = compacta ? undefined : marcacao

  async function executar(digitos: string, pedido: () => Promise<boolean>) {
    setOcupado(digitos)
    setAviso('')
    let ok = false
    try { ok = await pedido() } catch { ok = false }
    setOcupado(null)
    if (ok) setEscolhendo(null)
    else setAviso(AVISO_MARCACAO)
  }

  async function copiar(texto: string) {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
    try {
      await navigator.clipboard.writeText(texto)
      setAviso('Copiado')
      temporizador.current = setTimeout(() => setAviso(''), 2000)
    } catch {
      setAviso(AVISO_COPIA)
    }
  }

  const linhasRiscadas = listaRiscados.map(({ r, link }) => <li key={'riscado:' + link.digitos} className={styles.riscado}>
    <span className={styles.numero}><s>{link.texto}</s></span>
    <span className={styles.situacao}>{`${MOTIVO_RISCO[r.motivo]} · ${r.por ?? 'sistema'} · ${dia(r.em)}`}</span>
    {marcar && <Button type="button" variant="ghost" size="lg" disabled={ocupado === link.digitos} aria-label={`Desfazer marcação de ${link.texto}`}
      onClick={() => executar(link.digitos, () => marcar.desmarcar(link.digitos))}>Desfazer</Button>}
  </li>)
  const status = <p role="status" className={styles.aviso}>{aviso}</p>

  if (numeros.length === 0) return <div className={styles.raiz}>
    {contato}
    <p className={styles.vazio}>Sem telefone cadastrado</p>
    {linhasRiscadas.length > 0 && <ul className={styles.lista}>{linhasRiscadas}</ul>}
    {linhasRiscadas.length > 0 && status}
  </div>

  const confirmado = whatsappConfirmado ? linkTelefone(whatsappConfirmado)?.digitos : undefined
  const limite = VISIVEIS_NA_COMPACTA[botoes]
  const visiveis = compacta && !aberta ? numeros.slice(0, limite) : numeros
  const restantes = numeros.length - limite

  return <div className={styles.raiz}>
    {contato}
    <ul id={idLista} className={styles.lista}>
      {visiveis.map(n => {
        const texto = compacta ? null : situacao(tentativasPorNumero[n.digitos])
        const ocupada = ocupado === n.digitos
        return <li key={n.digitos} className={styles.linha}>
          <span className={styles.numero}>
            {n.texto}
            {n.digitos === confirmado && <span className={styles.selo} role="img" aria-label="WhatsApp confirmado">✓WA</span>}
          </span>
          <span className={styles.acoes}>
            <Button asChild variant="outline" size="lg" className={escrito ? styles.acaoTexto : styles.acao}>
              <a href={n.tel} aria-label={`Ligar para ${n.texto}`} title={escrito ? undefined : 'Ligar'} onClick={() => aoUsar?.(n.digitos, 'ligacao')}>
                {escrito ? 'Ligar' : <Phone aria-hidden="true" />}
              </a>
            </Button>
            <Button asChild variant="outline" size="lg" className={escrito ? styles.acaoTexto : styles.acao}>
              <a href={n.whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp para ${n.texto}`} title={escrito ? undefined : 'WhatsApp'} onClick={() => aoUsar?.(n.digitos, 'whatsapp')}>
                {escrito ? 'WhatsApp' : <MessageCircle aria-hidden="true" />}
              </a>
            </Button>
            {escrito && <Button type="button" variant="outline" size="lg" className={styles.acaoTexto} aria-label={`Copiar ${n.texto}`} onClick={() => copiar(n.texto)}>Copiar</Button>}
            {marcar && escolhendo !== n.digitos && <Button type="button" variant="ghost" size="lg" aria-label={`Marcar número ${n.texto}`} disabled={ocupada}
              onClick={() => { setAviso(''); setEscolhendo(n.digitos) }}>Marcar número</Button>}
          </span>
          {texto && <span className={styles.situacao}>{texto}</span>}
          {marcar && escolhendo === n.digitos && <span className={styles.motivos} role="group" aria-label={`Motivo para marcar ${n.texto}`}>
            {MOTIVOS.map(m => <Button key={m} type="button" variant="outline" size="lg" disabled={ocupada}
              onClick={() => executar(n.digitos, () => marcar.marcar(n.digitos, m))}>{MOTIVO_RISCO[m]}</Button>)}
            <Button type="button" variant="ghost" size="lg" disabled={ocupada} onClick={() => setEscolhendo(null)}>Cancelar</Button>
          </span>}
        </li>
      })}
      {linhasRiscadas}
    </ul>
    {compacta && restantes > 0 && <Button type="button" variant="ghost" size="lg" className={styles.alternar} aria-expanded={aberta} aria-controls={idLista} onClick={() => setAberta(!aberta)}>
      {aberta ? 'mostrar menos' : restantes === 1 ? 'mais 1 número' : `mais ${restantes} números`}
    </Button>}
    {status}
  </div>
}
