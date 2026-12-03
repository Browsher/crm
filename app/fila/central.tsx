import { BotaoLink } from '@/src/components/ui/botao-link'
import { FormLocalizar } from './form-localizar'
import { CalendarDays, Building2, Search } from 'lucide-react'
import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'
import styles from './central.module.css'

export function CentralProspeccao(_props: {atendimento?:string|null} = {}) {
  void _props
  return <main className={styles.pagina}>
    <CabecalhoPagina titulo="Prospecção" descricao="Escolha o que você quer fazer." />
    <section aria-label="Atividades de Prospecção" className={styles.atividades}>
      <article className={styles.destaque}>
        <div className={styles.apresentacao}><span className={styles.icone}><Search aria-hidden="true" /></span><div><h2>Localizar empresas</h2><p>Escolha a origem das empresas. Depois, filtre por nicho e bairro para continuar os atendimentos.</p></div></div>
        <FormLocalizar />
      </article>
      <div className={styles.opcoes}>
        <article className={styles.opcao}><CalendarDays aria-hidden="true" /><div><h2>Buscas no Google</h2><p>Defina o nicho e a região de cada dia. As empresas entregues entram na sua prospecção pessoal. Você escolhe quando iniciar o atendimento.</p></div><BotaoLink href="/fila/google" variant="outline">Planejar buscas</BotaoLink></article>
        <article className={styles.opcao}><Building2 aria-hidden="true" /><div><h2>Banco de empresas</h2><p>Busque novas empresas. Os resultados elegíveis entram automaticamente na sua prospecção pessoal, sem iniciar atendimento.</p></div><BotaoLink href="/fila/buscar?fonte=banco" variant="outline">Buscar novas empresas</BotaoLink></article>
      </div>

    </section>
  </main>
}
