'use client'

import Link, { useLinkStatus } from 'next/link'
import { useContext, useEffect, type ComponentProps } from 'react'
import { Button } from './button'
import { IndicadorPendente } from './indicador-pendente'
import { ContextoRegiaoPendente } from './regiao-pendente'

// Precisa estar dentro do Link: useLinkStatus lê o estado do Link mais próximo.
// Só fica pendente se a navegação começou; clique barrado por outro código
// (preventDefault) não navega e não gira.
export function IndicadorDoLink({ aoMudar }: { aoMudar?: (pendente: boolean) => void }) {
  const { pending } = useLinkStatus()
  const regiao = useContext(ContextoRegiaoPendente)
  useEffect(() => {
    aoMudar?.(pending)
    regiao?.(pending)
  }, [pending, aoMudar, regiao])
  // Se o link some pendente (última página), a região não pode ficar esmaecida.
  useEffect(() => () => regiao?.(false), [regiao])
  return <IndicadorPendente pendente={pending} />
}

type Props = ComponentProps<typeof Link> & Pick<ComponentProps<typeof Button>, 'variant' | 'size'>

export function BotaoLink({ variant, size, className, children, ...link }: Props) {
  return <Button asChild variant={variant} size={size} className={className}>
    <Link {...link}><IndicadorDoLink />{children}</Link>
  </Button>
}
