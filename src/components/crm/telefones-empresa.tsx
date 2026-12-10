'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/src/components/ui/button'
import { linkTelefone, type LinkTelefone } from '@/src/lib/telefone'
import styles from './telefones-empresa.module.css'

type Props = {
  telefones: string[]
  contatoNome?: string | null
  whatsappConfirmado?: string | null
  variante: 'compacta' | 'completa'
}

const AVISO_FALHA = 'Não foi possível copiar. Selecione o número e copie manualmente.'

export function TelefonesEmpresa({ telefones, contatoNome, whatsappConfirmado, variante }: Props) {
  const idLista = useId()
  const [aberta, setAberta] = useState(false)
  const [aviso, setAviso] = useState('')
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (temporizador.current) clearTimeout(temporizador.current) }, [])

  const numeros = telefones.map(linkTelefone).filter((n): n is LinkTelefone => n !== null)
    .filter((n, i, todos) => todos.findIndex(o => o.digitos === n.digitos) === i)
  const contato = contatoNome && <p className={styles.contato}>Contato: {contatoNome}</p>
  if (numeros.length === 0) return <div className={styles.raiz}>
    {contato}
    <p className={styles.vazio}>Sem telefone cadastrado</p>
  </div>

  const confirmado = whatsappConfirmado ? linkTelefone(whatsappConfirmado)?.digitos : undefined
  const compacta = variante === 'compacta'
  const visiveis = compacta && !aberta ? numeros.slice(0, 1) : numeros
  const restantes = numeros.length - 1

  async function copiar(texto: string) {
    if (temporizador.current) clearTimeout(temporizador.current)
    temporizador.current = null
    try {
      await navigator.clipboard.writeText(texto)
      setAviso('Copiado')
      temporizador.current = setTimeout(() => setAviso(''), 2000)
    } catch {
      setAviso(AVISO_FALHA)
    }
  }

  return <div className={styles.raiz}>
    {contato}
    <ul id={idLista} className={styles.lista}>
      {visiveis.map(n => <li key={n.digitos} className={styles.linha}>
        <span className={styles.numero}>
          {n.texto}
          {n.digitos === confirmado && <span className={styles.selo} role="img" aria-label="WhatsApp confirmado">✓WA</span>}
        </span>
        <span className={styles.acoes}>
          <Button asChild variant="outline" size="lg" className={styles.acao}>
            <a href={n.tel} aria-label={`Ligar para ${n.texto}`}>Ligar</a>
          </Button>
          <Button asChild variant="outline" size="lg" className={styles.acao}>
            <a href={n.whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp para ${n.texto}`}>WhatsApp</a>
          </Button>
          <Button type="button" variant="outline" size="lg" className={styles.acao} aria-label={`Copiar ${n.texto}`} onClick={() => copiar(n.texto)}>Copiar</Button>
        </span>
      </li>)}
    </ul>
    {compacta && restantes > 0 && <Button type="button" variant="ghost" size="lg" className={styles.alternar} aria-expanded={aberta} aria-controls={idLista} onClick={() => setAberta(!aberta)}>
      {aberta ? 'mostrar menos' : restantes === 1 ? 'mais 1 número' : `mais ${restantes} números`}
    </Button>}
    <p role="status" className={styles.aviso}>{aviso}</p>
  </div>
}
