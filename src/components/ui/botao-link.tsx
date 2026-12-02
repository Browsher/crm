'use client'

import Link, { useLinkStatus } from 'next/link'
import { useContext, useEffect, useRef, type ComponentProps } from 'react'
import { Button } from './button'
import { IndicadorPendente } from './indicador-pendente'
import { ContextoRegiaoPendente } from './regiao-pendente'

// Precisa estar dentro do Link: useLinkStatus lê o estado do Link mais próximo.
// Só fica pendente se a navegação começou; clique barrado por outro código
// (preventDefault) não navega e não gira.
export function IndicadorDoLink({ aoMudar }: { aoMudar?: (pendente: boolean) => void }) {
  const { pending } = useLinkStatus()
  const regiao = useContext(ContextoRegiaoPendente)
  // Avisa só mudanças reais: quem ouve (menu, região) conta os links
  // pendentes. Montar parado não avisa nada; sumir girando avisa que parou,
  // senão o menu e a lista ficariam presos esperando.
  const avisado = useRef(false)
  useEffect(() => {
    if (pending === avisado.current) return
    avisado.current = pending
    aoMudar?.(pending)
    regiao?.(pending)
  }, [pending, aoMudar, regiao])
  useEffect(() => () => {
    if (!avisado.current) return
    avisado.current = false
    aoMudar?.(false)
    regiao?.(false)
  }, [aoMudar, regiao])
  return <IndicadorPendente pendente={pending} />
}

type Props = ComponentProps<typeof Link> & Pick<ComponentProps<typeof Button>, 'variant' | 'size'>

export function BotaoLink({ variant, size, className, children, ...link }: Props) {
  return <Button asChild variant={variant} size={size} className={className}>
    <Link {...link}><IndicadorDoLink />{children}</Link>
  </Button>
}
