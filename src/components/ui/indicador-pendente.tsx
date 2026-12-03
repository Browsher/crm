import { LoaderCircle } from 'lucide-react'

// Só o visual: quem sabe se está pendente é o Link (useLinkStatus) ou a
// transição do formulário. O CSS em src/styles/ui.css esconde enquanto
// parado e mostra após 100 ms, para não piscar em navegação instantânea.
export function IndicadorPendente({ pendente }: { pendente: boolean }) {
  return <>
    <span data-slot="indicador-pendente" data-pendente={pendente ? 'true' : 'false'} aria-hidden="true"><LoaderCircle size={16} /></span>
    {pendente && <span className="sr-only">Carregando</span>}
  </>
}
