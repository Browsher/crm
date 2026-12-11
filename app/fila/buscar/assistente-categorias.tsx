'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type Ref } from 'react'
import { ChevronDown, LoaderCircle, Sparkles } from 'lucide-react'
import { MascoteAssistente } from '@/src/components/crm/assistente-ia-busca'
import stylesBusca from '@/src/components/crm/assistente-ia-busca.module.css'
import { linhaRegiaoVazia, PreviaRegioesAssistente, RegioesAssistente, regioesPreenchidas, type LinhaRegiaoAssistente } from '@/src/components/crm/assistente-ia-regioes'
import { PainelSobrepostoCrm } from '@/src/components/crm/painel-lateral'
import { Alert, AlertDescription, AlertTitle } from '@/src/components/ui/alert'
import { Button } from '@/src/components/ui/button'
import { Choice } from '@/src/components/ui/choice'
import { Dialog, DialogTrigger } from '@/src/components/ui/dialog'
import { Input } from '@/src/components/ui/input'
import { NativeSelect } from '@/src/components/ui/native-select'
import { Textarea } from '@/src/components/ui/textarea'
import { LIMITE_DESCRICAO_IA, type EntradaAssistente, type RegiaoAssistente, type ResultadoAssistente, type SugestoesBusca } from '@/src/lib/assistente-ia'
import {
  prepararAplicacaoSugestaoBanco, substituicoesDoRascunho, type CnaeConfirmado, type SelecaoPerfilBanco, type SugestaoBanco,
} from '@/src/lib/assistente-ia-banco'
import { cnaesDoTipo, TIPOS_EMPRESA, tiposDaCategoria, type CategoriaBanco, type TipoEmpresa } from '@/src/lib/assistente-ia-categorias-banco'
import { CONTATOS_BANCO, type FiltrosBanco } from '@/src/lib/banco-empresas'
import { useGuardaEdicao, type Edicao, type InformarEdicao } from '../google/guarda-edicao'
import styles from './assistente-categorias.module.css'
import { RevisaoPerfilBanco } from './revisao-perfil-banco'

const ROTULO = 'Sugerir filtros com IA'

type Props = {
  categorias: CategoriaBanco[]
  bloqueado: boolean
  filtrosAtuais: FiltrosBanco
  regioesAtuais: RegiaoAssistente[]
  quantidadeAtual: string
  restante: number
  aoAplicar: (campos: Partial<FiltrosBanco>, regioes?: RegiaoAssistente[], quantidade?: string) => void
  gerarAcao: (entrada: EntradaAssistente) => Promise<ResultadoAssistente<SugestaoBanco>>
}

export function AssistenteCategoriasBanco(props: Props) {
  const [aberto, setAberto] = useState(false)
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const { pedir, confirmacao } = useGuardaEdicao(null, edicao)
  const fechar = useCallback(() => setAberto(false), [])
  const pedirFechar = useCallback(() => pedir('dialogo'), [pedir])

  return <>
    <Dialog open={aberto} onOpenChange={valor => valor ? setAberto(true) : pedirFechar()}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" disabled={props.bloqueado}>
          <Sparkles aria-hidden="true" /><span>{ROTULO}</span>
        </Button>
      </DialogTrigger>
      {aberto && <EditorCategorias {...props} fechar={fechar} informarEdicao={setEdicao} pedirFechar={pedirFechar} />}
    </Dialog>
    {confirmacao}
  </>
}

function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim()
}

function pesquisarCategorias(categorias: CategoriaBanco[], consulta: string) {
  const termo = normalizar(consulta)
  if (!termo) return categorias
  return categorias.filter(categoria => [categoria.nome, ...categoria.produtos.flatMap(produto => [produto.nome, produto.sku])]
    .some(texto => normalizar(texto).includes(termo)))
}

type EditorProps = Props & { fechar: () => void; informarEdicao: InformarEdicao; pedirFechar: () => void }

const MENSAGEM_GERANDO = 'Preparando sugestões para esta categoria…'
const MENSAGEM_CATALOGO = 'Você ainda pode aplicar os CNAEs do catálogo.'
const MENSAGEM_PERFIL_INDISPONIVEL = 'Perfil de comprador temporariamente indisponível.'
const SELECAO_INICIAL: SelecaoPerfilBanco = { campos: [] }

function descreverCnaes(cnaes: CnaeConfirmado[]) {
  return <span className="grid gap-2">{cnaes.map(cnae => <span className="grid gap-1" key={cnae.codigo}>
    <span>{cnae.codigo} · {cnae.descricao}</span>
    {cnae.amplo && <strong>Escopo amplo. Pode incluir empresas de outros segmentos.</strong>}
    {cnae.motivo && <span>{cnae.motivo}</span>}
  </span>)}</span>
}

function detalhesSugestao(sugestao: SugestaoBanco) {
  return [
    ...(sugestao.cnaes?.length ? [{ rotulo: 'CNAEs principais', valor: descreverCnaes(sugestao.cnaes) }] : []),
    ...(sugestao.cnaesSecundarios?.length ? [{ rotulo: 'CNAEs secundários', valor: descreverCnaes(sugestao.cnaesSecundarios) }] : []),
    ...(sugestao.palavras?.length ? [{ rotulo: 'Palavras na razão social ou nome fantasia', valor: sugestao.palavras.join(', ') }] : []),
  ]
}

type Aplicacao = { campos: Partial<FiltrosBanco>; substituicoes: string[] } | { erro: string } | null

function EditorCategorias({
  categorias, filtrosAtuais, regioesAtuais, quantidadeAtual, restante, aoAplicar, gerarAcao, fechar, informarEdicao, pedirFechar,
}: EditorProps) {
  const [categoria, setCategoria] = useState<CategoriaBanco | null>(null)
  const [tipo, setTipo] = useState<TipoEmpresa | null>(null)
  const [marcados, setMarcados] = useState<string[]>([])
  const [linhas, setLinhas] = useState<LinhaRegiaoAssistente[]>(() => regioesAtuais.length
    ? regioesAtuais.map((regiao, id) => ({ ...regiao, id, bairros: regiao.bairros.join(', ') }))
    : [linhaRegiaoVazia(0)])
  const [regioesEditadas, setRegioesEditadas] = useState(false)
  const [refinar, setRefinar] = useState(false)
  // Contato e quantidade são do vendedor: valem depois que ele abriu Refinar, mesmo com a seção recolhida.
  const [refinarUsado, setRefinarUsado] = useState(false)
  const [contato, setContato] = useState<FiltrosBanco['contato']>(filtrosAtuais.contato)
  const [quantidade, setQuantidade] = useState(quantidadeAtual)
  const [especialidade, setEspecialidade] = useState('')
  const [detalhes, setDetalhes] = useState('')
  const [dados, setDados] = useState<SugestoesBusca<SugestaoBanco> | null>(null)
  const [escolhida, setEscolhida] = useState(0)
  const [selecoes, setSelecoes] = useState<Partial<Record<number, SelecaoPerfilBanco>>>({})
  const [erro, setErro] = useState<string | null>(null)
  const [pendente, setPendente] = useState(false)
  const enviando = useRef(false)
  const geracao = useRef(0)
  const proximaLinha = useRef(regioesAtuais.length || 1)
  const alvoFoco = useRef<HTMLElement | null>(null)
  const moverFoco = useRef(false)
  const tituloSugestoes = useRef<HTMLLegendElement>(null)
  const definirAlvoFoco = useCallback((elemento: HTMLElement | null) => { alvoFoco.current = elemento }, [])
  const id = useId()
  const alterado = Boolean(categoria || regioesEditadas)
  const tipos = categoria ? tiposDaCategoria(categoria) : []
  const lista = categoria && tipo ? cnaesDoTipo(categoria, tipo) : []
  const regioes = regioesPreenchidas(linhas, 20)
  const regioesParaAplicar = regioesEditadas ? regioes : undefined
  const limiteQuantidade = Math.max(1, Math.min(100, restante))
  const quantidadeValida = /^[0-9]+$/.test(quantidade) && Number(quantidade) >= 1 && Number(quantidade) <= limiteQuantidade
  const atual = dados?.sugestoes[escolhida]
  const somenteCatalogo = dados?.fonte === 'catalogo'
  const doVendedor: Partial<FiltrosBanco> = refinarUsado ? { contato } : {}

  function prepararAplicacao(): Aplicacao {
    if (atual) {
      const resultado = prepararAplicacaoSugestaoBanco(filtrosAtuais, atual, selecoes[escolhida] ?? SELECAO_INICIAL)
      if (!resultado.ok) return { erro: resultado.motivo }
      const campos = { ...resultado.campos, ...doVendedor }
      return { campos, substituicoes: substituicoesDoRascunho(filtrosAtuais, campos) }
    }
    if (!marcados.length) return null
    const campos = { cnaes: marcados, ...doVendedor }
    return { campos, substituicoes: substituicoesDoRascunho(filtrosAtuais, campos) }
  }
  const aplicacao = prepararAplicacao()
  const aplicavel = aplicacao && 'campos' in aplicacao && (!refinarUsado || quantidadeValida) ? aplicacao : null

  useLayoutEffect(() => {
    informarEdicao({ alterado, pendente, fechar })
    return () => informarEdicao(null)
  }, [alterado, pendente, fechar, informarEdicao])

  useLayoutEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    alvoFoco.current?.focus({ preventScroll: true })
  }, [categoria])

  useLayoutEffect(() => {
    if (!dados) return
    tituloSugestoes.current?.focus({ preventScroll: true })
    tituloSugestoes.current?.scrollIntoView?.({ block: 'start' })
  }, [dados])

  function invalidar() {
    geracao.current += 1
    setDados(null)
    setErro(null)
  }

  function escolherTipo(proximo: TipoEmpresa | null, origem: CategoriaBanco | null = categoria) {
    invalidar()
    setTipo(proximo)
    const primeiro = origem && proximo ? cnaesDoTipo(origem, proximo)[0] : undefined
    setMarcados(primeiro ? [primeiro.codigo] : [])
  }

  function escolherCategoria(proxima: CategoriaBanco | null) {
    moverFoco.current = true
    setCategoria(proxima)
    setEspecialidade('')
    const disponiveis = proxima ? tiposDaCategoria(proxima) : []
    escolherTipo(disponiveis.length === 1 ? disponiveis[0] : null, proxima)
  }

  function alternarCnae(codigo: string) {
    setMarcados(atuais => {
      const proximos = atuais.includes(codigo) ? atuais.filter(item => item !== codigo) : [...atuais, codigo]
      return lista.map(cnae => cnae.codigo).filter(item => proximos.includes(item))
    })
  }

  async function gerar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    // O portal separa os formulários no DOM, mas o evento React sobe até o formulário de origem.
    evento.stopPropagation()
    if (enviando.current || !categoria || !tipo || !quantidadeValida) return
    const pedido = geracao.current
    enviando.current = true
    setPendente(true)
    setDados(null)
    setErro(null)
    try {
      const resultado = await gerarAcao({
        produto: { categoria: categoria.id },
        tipo,
        ...(especialidade && { especialidade }),
        ...(detalhes.trim() && { detalhes: detalhes.trim() }),
        ...((regioes.length > 0 || regioesEditadas) && { regioes }),
      })
      if (pedido !== geracao.current) return
      if (resultado.ok) {
        setDados(resultado.valor)
        setEscolhida(0)
        setSelecoes({})
      } else {
        setErro(resultado.motivo)
      }
    } catch {
      if (pedido === geracao.current) setErro('Não foi possível gerar sugestões. Tente novamente ou preencha os critérios manualmente.')
    } finally {
      enviando.current = false
      setPendente(false)
    }
  }

  function aplicar() {
    if (pendente || !aplicavel) return
    aoAplicar(aplicavel.campos, regioesParaAplicar, refinarUsado ? quantidade : undefined)
    fechar()
  }

  const mensagemStatus = pendente ? MENSAGEM_GERANDO : somenteCatalogo ? `${MENSAGEM_PERFIL_INDISPONIVEL} ${MENSAGEM_CATALOGO}` : ''

  return <PainelSobrepostoCrm titulo={ROTULO}
    iconeTitulo={<MascoteAssistente estado={pendente ? 'gerando' : somenteCatalogo ? 'catalogo' : 'padrao'} />}
    descricao={categoria ? undefined : 'Escolha a categoria do produto e o tipo de empresa.'}
    aoFechar={pedirFechar} fecharBloqueado={pendente} ocupado={pendente} rodape={<div className={stylesBusca.rodape}>
      <span className="sr-only" role="status">{mensagemStatus}</span>
      <span className={stylesBusca.ajuda}>Os filtros escolhidos serão preenchidos no formulário de busca.</span>
      <Button type="button" disabled={pendente || !aplicavel} onClick={aplicar}>Aplicar filtros</Button>
    </div>}>
    <div className={stylesBusca.formulario}>
      {categoria ? <section className={stylesBusca.produtoSelecionado}>
        <div>
          <h3 ref={definirAlvoFoco} tabIndex={-1}>{categoria.nome}</h3>
          <p className={stylesBusca.ajuda}>{categoria.produtos.map(produto => produto.nome).join(', ')}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => escolherCategoria(null)}>Trocar categoria</Button>
      </section> : <BuscaCategoria categorias={categorias} inputRef={definirAlvoFoco} selecionar={escolherCategoria} />}
      {categoria && <>
        <fieldset className={styles.grupoEscolha}>
          <legend>Tipo de empresa</legend>
          <div className={styles.tipos}>
            {TIPOS_EMPRESA.filter(opcao => tipos.includes(opcao.id)).map(opcao => <label key={opcao.id}>
              <Choice type="radio" name="tipo" value={opcao.id} checked={tipo === opcao.id} onChange={() => escolherTipo(opcao.id)} />
              <span>{opcao.rotulo}</span>
            </label>)}
          </div>
        </fieldset>
        {lista.length > 0 && <fieldset className={styles.grupoEscolha}>
          <legend>CNAEs do catálogo</legend>
          <p className={stylesBusca.ajuda}>Ordenados por quantos produtos da categoria usam cada atividade.{atual && ' Com uma sugestão da IA escolhida, Aplicar usa a sugestão.'}</p>
          {lista.map(cnae => <label key={cnae.codigo} className={styles.cnae}>
            <Choice type="checkbox" name="cnae" value={cnae.codigo} checked={marcados.includes(cnae.codigo)} onChange={() => alternarCnae(cnae.codigo)} />
            <span>
              <span>{cnae.codigo} · {cnae.descricao}</span>
              <span className={stylesBusca.ajuda}>{cnae.produtos} de {categoria.produtos.length} produtos</span>
            </span>
          </label>)}
        </fieldset>}
        <RegioesAssistente linhas={linhas} limite={20}
          aoEditar={(linhaId, campo, valor) => {
            const dependentes = campo === 'estado' ? { cidade: '', bairros: '' } : campo === 'cidade' ? { bairros: '' } : {}
            setLinhas(atuais => atuais.map(linha => linha.id === linhaId ? { ...linha, ...dependentes, [campo]: valor } : linha))
            setRegioesEditadas(true)
            invalidar()
          }}
          aoRemover={linhaId => {
            setLinhas(atuais => atuais.filter(linha => linha.id !== linhaId))
            setRegioesEditadas(true)
            invalidar()
          }}
          aoAdicionar={() => {
            const proxima = proximaLinha.current++
            setLinhas(atuais => atuais.length < 20 ? [...atuais, linhaRegiaoVazia(proxima)] : atuais)
            invalidar()
          }} />
        <form className={stylesBusca.refinar} onSubmit={gerar}>
          <h3><Button type="button" variant="ghost" aria-expanded={refinar} aria-controls={id + '-refinar'}
            onClick={() => { setRefinar(aberto => !aberto); setRefinarUsado(true) }}>Refinar busca com IA<ChevronDown aria-hidden="true" /></Button></h3>
          <div id={id + '-refinar'} hidden={!refinar} className={stylesBusca.camposRefinamento}>
            {refinar && <>
              <fieldset className={styles.grupoEscolha}>
                <legend>Você define</legend>
                <label htmlFor={id + '-contato'}>Contato disponível</label>
                <NativeSelect id={id + '-contato'} name="contato" value={contato}
                  onChange={evento => setContato(evento.target.value as FiltrosBanco['contato'])}>
                  {CONTATOS_BANCO.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
                </NativeSelect>
                <label htmlFor={id + '-quantidade'}>Quantidade de empresas</label>
                <Input id={id + '-quantidade'} name="quantidade" type="number" inputMode="numeric" min={1} max={limiteQuantidade} required
                  value={quantidade} aria-invalid={!quantidadeValida} aria-describedby={id + '-quantidade-ajuda'}
                  onChange={evento => setQuantidade(evento.target.value)} />
                <span id={id + '-quantidade-ajuda'} className={stylesBusca.ajuda} role={quantidadeValida ? undefined : 'alert'}>
                  {quantidadeValida ? `Até ${limiteQuantidade} hoje.` : `Informe uma quantidade de 1 a ${limiteQuantidade}.`}
                </span>
              </fieldset>
              <fieldset className={styles.grupoEscolha}>
                <legend>A IA sugere a partir de</legend>
                {categoria.especialidades.length > 0 && <label className="grid gap-2">Especialidade do negócio
                  <NativeSelect name="especialidade" value={especialidade} onChange={evento => { setEspecialidade(evento.target.value); invalidar() }}>
                    <option value="">Qualquer especialidade</option>
                    {categoria.especialidades.map(opcao => <option key={opcao}>{opcao}</option>)}
                  </NativeSelect>
                </label>}
                <label className="grid gap-2">Detalhes da busca (opcional)
                  <Textarea name="detalhes" rows={2} maxLength={LIMITE_DESCRICAO_IA} value={detalhes}
                    placeholder="Ex.: Prefiro empresas que atendem condomínios."
                    onChange={evento => { setDetalhes(evento.target.value); invalidar() }} />
                </label>
              </fieldset>
              {!tipo && <p className={stylesBusca.ajuda}>Escolha o tipo de empresa para gerar sugestões.</p>}
              <div className={stylesBusca.gerar}><Button type="submit" variant="outline" disabled={pendente || !tipo || !quantidadeValida}>
                <Sparkles aria-hidden="true" /><span>{pendente ? 'Gerando sugestões…' : 'Gerar sugestões'}</span>
              </Button></div>
            </>}
          </div>
        </form>
      </>}
    </div>
    {pendente && <p className={stylesBusca.geracaoMascote} aria-hidden="true"><LoaderCircle size={18} /><span>{MENSAGEM_GERANDO}</span></p>}
    {erro && <Alert role="alert" variant="danger">{erro}</Alert>}
    {dados && <fieldset className={stylesBusca.sugestoes}>
      <legend ref={tituloSugestoes} tabIndex={-1}>Sugestões de público</legend>
      <p className={stylesBusca.ajuda} role="status">{dados.sugestoes.length} {dados.sugestoes.length === 1 ? 'opção disponível' : 'opções disponíveis'}. Escolha uma para preencher o formulário.</p>
      {somenteCatalogo && <Alert variant="warning" role="note">
        <AlertTitle>{MENSAGEM_CATALOGO}</AlertTitle>
        <AlertDescription>{MENSAGEM_PERFIL_INDISPONIVEL}</AlertDescription>
      </Alert>}
      {dados.sugestoes.map((sugestao, indice) => {
        const ativa = escolhida === indice
        const titulo = `${id}-opcao-${indice}`
        return <div key={indice} className={stylesBusca.opcaoRevisavel} role="group" aria-labelledby={titulo}>
          <label className={stylesBusca.opcaoCabecalho}>
            <Choice type="radio" name={id + '-sugestao'} value={indice} checked={ativa} onChange={() => setEscolhida(indice)}
              aria-labelledby={titulo} aria-describedby={titulo + '-descricao'} />
            <span><strong id={titulo}>{sugestao.titulo}</strong><span id={titulo + '-descricao'} className={stylesBusca.ajuda}>{sugestao.descricao}</span></span>
          </label>
          <section className={stylesBusca.opcaoSecao}>
            <h3>Atividade e região</h3>
            <span className={stylesBusca.detalhes}>{detalhesSugestao(sugestao).map(({ rotulo, valor }) =>
              <span key={rotulo}><span className={stylesBusca.ajuda}>{rotulo}</span><span>{valor}</span></span>)}</span>
            {ativa && <PreviaRegioesAssistente regioes={regioesParaAplicar ?? regioes} />}
          </section>
          {ativa && <RevisaoPerfilBanco perfil={sugestao.perfilEmpresa} selecao={selecoes[indice] ?? SELECAO_INICIAL}
            alterar={proxima => setSelecoes(atuais => ({ ...atuais, [indice]: proxima }))} />}
        </div>
      })}
    </fieldset>}
    {aplicacao && 'erro' in aplicacao && <Alert variant="danger">{aplicacao.erro}</Alert>}
    {aplicavel && aplicavel.substituicoes.length > 0 && <Alert role="status" variant="warning">
      <AlertTitle>Filtros do rascunho que serão substituídos</AlertTitle>
      <AlertDescription><ul className="list-disc pl-5">{aplicavel.substituicoes.map(campo => <li key={campo}>{campo}</li>)}</ul></AlertDescription>
    </Alert>}
  </PainelSobrepostoCrm>
}

type BuscaProps = {
  categorias: CategoriaBanco[]
  inputRef: Ref<HTMLInputElement>
  selecionar: (categoria: CategoriaBanco) => void
}

function BuscaCategoria({ categorias, inputRef, selecionar }: BuscaProps) {
  const [consulta, setConsulta] = useState('')
  const [aberta, setAberta] = useState(false)
  const [ativa, setAtiva] = useState(-1)
  const id = useId()
  const resultados = aberta ? pesquisarCategorias(categorias, consulta) : []
  const idAtivo = ativa >= 0 && resultados[ativa] ? id + '-' + ativa : undefined

  useEffect(() => {
    if (!aberta) return
    // O diálogo trata Escape na captura do documento. A lista fecha primeiro quando tem o foco.
    const fecharLista = (evento: globalThis.KeyboardEvent) => {
      if (evento.key !== 'Escape' || !(evento.target instanceof HTMLElement) || evento.target.id !== id + '-campo') return
      evento.preventDefault()
      setAberta(false)
      setAtiva(-1)
    }
    window.addEventListener('keydown', fecharLista, true)
    return () => window.removeEventListener('keydown', fecharLista, true)
  }, [aberta, id])

  function navegar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.nativeEvent.isComposing) return
    if (evento.key === 'Enter') {
      evento.preventDefault()
      if (idAtivo) selecionar(resultados[ativa])
      return
    }
    if (evento.key !== 'ArrowDown' && evento.key !== 'ArrowUp') return
    evento.preventDefault()
    const quantidade = pesquisarCategorias(categorias, consulta).length
    if (!quantidade) return
    setAberta(true)
    setAtiva(evento.key === 'ArrowDown' ? Math.min(ativa + 1, quantidade - 1) : ativa <= 0 ? quantidade - 1 : ativa - 1)
  }

  return <div className={stylesBusca.buscaProduto}>
    <label className={stylesBusca.tituloBusca} id={id + '-rotulo'} htmlFor={id + '-campo'}>Escolher categoria</label>
    <Input id={id + '-campo'} name="categoria" ref={inputRef} value={consulta} placeholder="Busque por categoria, produto ou SKU" autoComplete="off"
      role="combobox" aria-autocomplete="list" aria-expanded={aberta && resultados.length > 0}
      aria-controls={aberta && resultados.length ? id + '-lista' : undefined} aria-activedescendant={idAtivo}
      onFocus={() => setAberta(true)}
      onClick={() => setAberta(true)}
      onBlur={() => { setAberta(false); setAtiva(-1) }}
      onChange={evento => { setConsulta(evento.target.value); setAberta(true); setAtiva(-1) }}
      onKeyDown={navegar} />
    {aberta && (resultados.length ? <ul id={id + '-lista'} role="listbox" aria-labelledby={id + '-rotulo'} className={stylesBusca.listaProdutos}>
      {resultados.map((categoria, indice) => <li key={categoria.id} id={id + '-' + indice} role="option" aria-selected={ativa === indice}
        className={styles.opcaoCategoria} onMouseDown={evento => evento.preventDefault()} onClick={() => selecionar(categoria)}>
        <span>{categoria.nome}</span>
        <small>{categoria.produtos.length} {categoria.produtos.length === 1 ? 'produto' : 'produtos'}</small>
      </li>)}
    </ul> : <p className={stylesBusca.ajuda} role="status">Nenhuma categoria encontrada. Confira o nome ou SKU.</p>)}
  </div>
}
