'use client'

import { createContext, useCallback, useState, type ComponentProps } from 'react'

// Contexto e não parâmetro: as listas do Google (entregas.tsx, entrega.tsx)
// são componentes de servidor e não podem receber função da página.
export const ContextoRegiaoPendente = createContext<((pendente: boolean) => void) | null>(null)

// `as="section"` mantém o ponto de referência de uma lista com título, como a
// de resultados do Localizar.
export function RegiaoPendente({ children, pendente = false, as: Elemento = 'div', ...props }: ComponentProps<'div'> & { pendente?: boolean; as?: 'div' | 'section' }) {
  const [linkPendente, setLinkPendente] = useState(false)
  const informar = useCallback((valor: boolean) => setLinkPendente(valor), [])
  return <ContextoRegiaoPendente.Provider value={informar}>
    <Elemento {...props} data-regiao-pendente="" aria-busy={pendente || linkPendente}>{children}</Elemento>
  </ContextoRegiaoPendente.Provider>
}
