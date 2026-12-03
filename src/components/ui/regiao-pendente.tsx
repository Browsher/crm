'use client'

import { createContext, useCallback, useState, type ComponentProps } from 'react'

// Contexto e não parâmetro: as listas do Google (entregas.tsx, entrega.tsx)
// são componentes de servidor e não podem receber função da página.
export const ContextoRegiaoPendente = createContext<((pendente: boolean) => void) | null>(null)

// `as="section"` mantém o ponto de referência de uma lista com título, como a
// de resultados do Localizar.
export function RegiaoPendente({ children, pendente = false, as: Elemento = 'div', ...props }: ComponentProps<'div'> & { pendente?: boolean; as?: 'div' | 'section' }) {
  // Conta os links pendentes: tocar em "Próxima semana" e depois em "Semana
  // anterior" não pode desligar a região enquanto uma navegação continua.
  const [linksPendentes, setLinksPendentes] = useState(0)
  const informar = useCallback((valor: boolean) => setLinksPendentes(n => Math.max(0, n + (valor ? 1 : -1))), [])
  return <ContextoRegiaoPendente.Provider value={informar}>
    <Elemento {...props} data-regiao-pendente="" aria-busy={pendente || linksPendentes > 0}>{children}</Elemento>
  </ContextoRegiaoPendente.Provider>
}
