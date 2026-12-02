'use client'

import { createContext, useCallback, useState, type ComponentProps } from 'react'

// Contexto e não parâmetro: as listas do Google (entregas.tsx, entrega.tsx)
// são componentes de servidor e não podem receber função da página.
export const ContextoRegiaoPendente = createContext<((pendente: boolean) => void) | null>(null)

export function RegiaoPendente({ children, pendente = false, ...props }: ComponentProps<'div'> & { pendente?: boolean }) {
  const [linkPendente, setLinkPendente] = useState(false)
  const informar = useCallback((valor: boolean) => setLinkPendente(valor), [])
  return <ContextoRegiaoPendente.Provider value={informar}>
    <div {...props} data-regiao-pendente="" aria-busy={pendente || linkPendente}>{children}</div>
  </ContextoRegiaoPendente.Provider>
}
