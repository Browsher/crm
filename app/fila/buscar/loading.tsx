import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'
import { Card, CardContent } from '@/src/components/ui/card'
import { Skeleton } from '@/src/components/ui/skeleton'
import styles from '@/src/components/crm/busca-empresas.module.css'

export default function Loading() {
  return <main className={styles.pagina} style={{ maxWidth: 1420, marginInline: 'auto' }} aria-busy="true">
    <CabecalhoPagina titulo="Banco de empresas" /><p role="status">Carregando o banco de empresas...</p>
    {[0, 1, 2].map(i => <Card key={i}><CardContent><Skeleton style={{ height: '5rem' }} /></CardContent></Card>)}
  </main>
}
