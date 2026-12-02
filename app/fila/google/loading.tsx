import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'
import { Card, CardContent } from '@/src/components/ui/card'
import { Skeleton } from '@/src/components/ui/skeleton'
import styles from './google.module.css'

export default function Loading() {
  return <main className={styles.pagina} aria-busy="true">
    <CabecalhoPagina titulo="Buscas no Google" /><p role="status">Carregando o planejamento...</p>
    {[0, 1, 2].map(i => <Card key={i}><CardContent><Skeleton style={{ height: '5rem' }} /></CardContent></Card>)}
  </main>
}
