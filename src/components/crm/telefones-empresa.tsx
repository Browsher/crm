'use client'
import { useId, useState } from 'react'
import { MessageCircle, Phone } from 'lucide-react'
import { Button } from '@/src/components/ui/button'
import { linkTelefone, type LinkTelefone } from '@/src/lib/telefone'
import styles from './telefones-empresa.module.css'

type Props = {
  telefones: string[]
  contatoNome?: string | null
  whatsappConfirmado?: string | null
  variante: 'compacta' | 'completa'
}

// No card, até dois números ficam à vista; do terceiro em diante, atrás de "mais N".
const VISIVEIS_NA_COMPACTA = 2

export function TelefonesEmpresa({ telefones, contatoNome, whatsappConfirmado, variante }: Props) {
  const idLista = useId()
  const [aberta, setAberta] = useState(false)

  const numeros = telefones.map(linkTelefone).filter((n): n is LinkTelefone => n !== null)
    .filter((n, i, todos) => todos.findIndex(o => o.digitos === n.digitos) === i)
  const contato = contatoNome && <p className={styles.contato}>Contato: {contatoNome}</p>
  if (numeros.length === 0) return <div className={styles.raiz}>
    {contato}
    <p className={styles.vazio}>Sem telefone cadastrado</p>
  </div>

  const confirmado = whatsappConfirmado ? linkTelefone(whatsappConfirmado)?.digitos : undefined
  const compacta = variante === 'compacta'
  const visiveis = compacta && !aberta ? numeros.slice(0, VISIVEIS_NA_COMPACTA) : numeros
  const restantes = numeros.length - VISIVEIS_NA_COMPACTA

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
            <a href={n.tel} aria-label={`Ligar para ${n.texto}`} title="Ligar"><Phone aria-hidden="true" /></a>
          </Button>
          <Button asChild variant="outline" size="lg" className={styles.acao}>
            <a href={n.whatsapp} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp para ${n.texto}`} title="WhatsApp">
              <MessageCircle aria-hidden="true" />
            </a>
          </Button>
        </span>
      </li>)}
    </ul>
    {compacta && restantes > 0 && <Button type="button" variant="ghost" size="lg" className={styles.alternar} aria-expanded={aberta} aria-controls={idLista} onClick={() => setAberta(!aberta)}>
      {aberta ? 'mostrar menos' : restantes === 1 ? 'mais 1 número' : `mais ${restantes} números`}
    </Button>}
  </div>
}
