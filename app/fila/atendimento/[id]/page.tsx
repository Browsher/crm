import { BotaoLink } from '@/src/components/ui/botao-link'
import { CabecalhoPagina } from '@/src/components/crm/cabecalho-pagina'
import { urlPessoal } from '@/src/lib/prospeccao-pessoal'
import { Formulario } from '../../formulario'
import { lerPaginaAtendimento, type PropsAtendimento } from '../conteudo'

export default async function PaginaAtendimento(props: PropsAtendimento) {
  const dados = await lerPaginaAtendimento(props)
  const { empresa, filtros } = dados
  return <main className="grid gap-6"><CabecalhoPagina titulo={empresa.nome} descricao="Atendimento da empresa selecionada." acoes={<BotaoLink href={urlPessoal(filtros, Number(filtros.pagina || 1), true)} variant="outline">Voltar para minhas empresas</BotaoLink>} /><Formulario {...dados} /></main>
}
