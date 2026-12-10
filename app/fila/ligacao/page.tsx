import { BotaoLink } from '@/src/components/ui/botao-link'
import { exigir } from '@/src/server/autenticacao/guarda'
import { filtrosDaLigacao, urlLigacao } from '@/src/lib/modo-ligacao'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import { ModoLigacao } from './modo'
import styles from './ligacao.module.css'

function rotuloFiltros(filtros: FiltrosPessoais): string {
  const partes = [filtros.nicho, filtros.endereco].filter(Boolean)
  return partes.length ? 'Minha prospecção: ' + partes.join(', ') : 'Minha prospecção'
}

export default async function PaginaLigacao({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await exigir('vendedor')
  const lidos = filtrosDaLigacao(await searchParams)
  if (!lidos.ok) return <main className={styles.pagina}>
    <div role="alert" className={styles.invalido}>
      <p>Um dos filtros é inválido. Limpe os filtros e tente novamente.</p>
      <BotaoLink href="/fila/localizar" variant="outline">Voltar para Localizar</BotaoLink>
    </div>
  </main>
  return <ModoLigacao key={urlLigacao(lidos.filtros, lidos.pularSemTelefone)} filtros={lidos.filtros} pularSemTelefone={lidos.pularSemTelefone} rotuloFiltros={rotuloFiltros(lidos.filtros)} />
}
