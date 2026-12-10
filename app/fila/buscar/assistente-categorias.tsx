'use client'

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { Sparkles } from 'lucide-react'
import { MascoteAssistente } from '@/src/components/crm/assistente-ia-busca'
import stylesBusca from '@/src/components/crm/assistente-ia-busca.module.css'
import { linhaRegiaoVazia, RegioesAssistente, regioesPreenchidas, type LinhaRegiaoAssistente } from '@/src/components/crm/assistente-ia-regioes'
import { PainelSobrepostoCrm } from '@/src/components/crm/painel-lateral'
import { Alert, AlertDescription, AlertTitle } from '@/src/components/ui/alert'
import { Button } from '@/src/components/ui/button'
import { Choice } from '@/src/components/ui/choice'
import { Dialog, DialogTrigger } from '@/src/components/ui/dialog'
import { Input } from '@/src/components/ui/input'
import type { EntradaAssistente, RegiaoAssistente, ResultadoAssistente } from '@/src/lib/assistente-ia'
import { substituicoesDoRascunho, type SugestaoBanco } from '@/src/lib/assistente-ia-banco'
import { cnaesDoTipo, TIPOS_EMPRESA, tiposDaCategoria, type CategoriaBanco, type TipoEmpresa } from '@/src/lib/assistente-ia-categorias-banco'
import type { FiltrosBanco } from '@/src/lib/banco-empresas'
import { useGuardaEdicao, type Edicao, type InformarEdicao } from '../google/guarda-edicao'
import styles from './assistente-categorias.module.css'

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

function EditorCategorias({ categorias, filtrosAtuais, regioesAtuais, aoAplicar, fechar, informarEdicao, pedirFechar }: EditorProps) {
  const [categoria, setCategoria] = useState<CategoriaBanco | null>(null)
  const [tipo, setTipo] = useState<TipoEmpresa | null>(null)
  const [marcados, setMarcados] = useState<string[]>([])
  const [linhas, setLinhas] = useState<LinhaRegiaoAssistente[]>(() => regioesAtuais.length
    ? regioesAtuais.map((regiao, id) => ({ ...regiao, id, bairros: regiao.bairros.join(', ') }))
    : [linhaRegiaoVazia(0)])
  const [regioesEditadas, setRegioesEditadas] = useState(false)
  const proximaLinha = useRef(regioesAtuais.length || 1)
  const alvoFoco = useRef<HTMLElement | null>(null)
  const moverFoco = useRef(false)
  const definirAlvoFoco = useCallback((elemento: HTMLElement | null) => { alvoFoco.current = elemento }, [])
  const alterado = Boolean(categoria || regioesEditadas)
  const tipos = categoria ? tiposDaCategoria(categoria) : []
  const lista = categoria && tipo ? cnaesDoTipo(categoria, tipo) : []
  const regioesParaAplicar = regioesEditadas ? regioesPreenchidas(linhas, 20) : undefined
  const campos: Partial<FiltrosBanco> | null = marcados.length ? { cnaes: marcados } : null
  const substituicoes = campos ? substituicoesDoRascunho(filtrosAtuais, campos) : []

  useLayoutEffect(() => {
    informarEdicao({ alterado, pendente: false, fechar })
    return () => informarEdicao(null)
  }, [alterado, fechar, informarEdicao])

  useLayoutEffect(() => {
    if (!moverFoco.current) return
    moverFoco.current = false
    alvoFoco.current?.focus({ preventScroll: true })
  }, [categoria])

  function escolherTipo(proximo: TipoEmpresa | null, origem: CategoriaBanco | null = categoria) {
    setTipo(proximo)
    const primeiro = origem && proximo ? cnaesDoTipo(origem, proximo)[0] : undefined
    setMarcados(primeiro ? [primeiro.codigo] : [])
  }

  function escolherCategoria(proxima: CategoriaBanco | null) {
    moverFoco.current = true
    setCategoria(proxima)
    const disponiveis = proxima ? tiposDaCategoria(proxima) : []
    escolherTipo(disponiveis.length === 1 ? disponiveis[0] : null, proxima)
  }

  function alternarCnae(codigo: string) {
    setMarcados(atuais => {
      const proximos = atuais.includes(codigo) ? atuais.filter(item => item !== codigo) : [...atuais, codigo]
      return lista.map(cnae => cnae.codigo).filter(item => proximos.includes(item))
    })
  }

  function aplicar() {
    if (!campos) return
    aoAplicar(campos, regioesParaAplicar, undefined)
    fechar()
  }

  return <PainelSobrepostoCrm titulo={ROTULO}
    iconeTitulo={<MascoteAssistente estado="padrao" />}
    descricao={categoria ? undefined : 'Escolha a categoria do produto e o tipo de empresa.'}
    aoFechar={pedirFechar} rodape={<div className={stylesBusca.rodape}>
      <span className={stylesBusca.ajuda}>Os filtros escolhidos serão preenchidos no formulário de busca.</span>
      <Button type="button" disabled={!campos} onClick={aplicar}>Aplicar filtros</Button>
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
          <p className={stylesBusca.ajuda}>Ordenados por quantos produtos da categoria usam cada atividade.</p>
          {lista.map(cnae => <label key={cnae.codigo} className={styles.cnae}>
            <Choice type="checkbox" name="cnae" value={cnae.codigo} checked={marcados.includes(cnae.codigo)} onChange={() => alternarCnae(cnae.codigo)} />
            <span>
              <span>{cnae.codigo} · {cnae.descricao}</span>
              <span className={stylesBusca.ajuda}>{cnae.produtos} de {categoria.produtos.length} produtos</span>
            </span>
          </label>)}
        </fieldset>}
        <RegioesAssistente linhas={linhas} limite={20}
          aoEditar={(id, campo, valor) => {
            const dependentes = campo === 'estado' ? { cidade: '', bairros: '' } : campo === 'cidade' ? { bairros: '' } : {}
            setLinhas(atuais => atuais.map(linha => linha.id === id ? { ...linha, ...dependentes, [campo]: valor } : linha))
            setRegioesEditadas(true)
          }}
          aoRemover={id => {
            setLinhas(atuais => atuais.filter(linha => linha.id !== id))
            setRegioesEditadas(true)
          }}
          aoAdicionar={() => {
            const id = proximaLinha.current++
            setLinhas(atuais => atuais.length < 20 ? [...atuais, linhaRegiaoVazia(id)] : atuais)
          }} />
        {substituicoes.length > 0 && <Alert role="status" variant="warning">
          <AlertTitle>Filtros do rascunho que serão substituídos</AlertTitle>
          <AlertDescription><ul className="list-disc pl-5">{substituicoes.map(campo => <li key={campo}>{campo}</li>)}</ul></AlertDescription>
        </Alert>}
      </>}
    </div>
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
