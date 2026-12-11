'use client'

import { useEffect, useState } from 'react'
import { Phone } from 'lucide-react'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { Button } from '@/src/components/ui/button'
import { Choice } from '@/src/components/ui/choice'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/src/components/ui/dialog'
import { NativeSelect } from '@/src/components/ui/native-select'
import type { FiltrosPessoais } from '@/src/lib/prospeccao-pessoal'
import { descartarRodada, urlLigacao } from '@/src/lib/modo-ligacao'
import { contatoPendente } from '@/src/features/contato/rascunho'
import { lerPaginaLigacaoAcao } from '../ligacao/acoes'
import styles from './comecar-ligacao.module.css'

const OUTROS: Array<[keyof FiltrosPessoais, string]> = [
  ['nome', 'Nome'], ['cnpj', 'CNPJ'], ['cnae', 'CNAE'], ['uf', 'Estado'], ['cidade', 'Cidade'],
  ['cep', 'CEP'], ['porte', 'Porte'], ['aberturaDe', 'Abertura a partir de'], ['aberturaAte', 'Abertura até'],
]

// Os mesmos rótulos que o Porte da Localizar mostra (pessoal.tsx).
const PORTES: Record<string, string> = { MEI: 'MEI', ME: 'Microempresa (ME)', EPP: 'Pequeno porte (EPP)', DEMAIS: 'Demais portes', sem: 'Sem informação' }
function valorLegivel(campo: keyof FiltrosPessoais, valor: string): string {
  if (campo === 'porte') return PORTES[valor] ?? valor
  if ((campo === 'aberturaDe' || campo === 'aberturaAte') && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor.split('-').reverse().join('/')
  return valor
}

type Resultado = { chave: string; total: number | null }

export function ComecarLigacao({ filtros, nichos, bairros }: { filtros: FiltrosPessoais; nichos: string[]; bairros: string[] }) {
  return <Dialog>
    <DialogTrigger asChild><Button type="button"><Phone aria-hidden="true" />Modo ligação</Button></DialogTrigger>
    <DialogContent>
      <Painel filtros={filtros} nichos={nichos} bairros={bairros} />
    </DialogContent>
  </Dialog>
}

// Monta só com o painel aberto: cada abertura recomeça dos filtros da Localizar.
function Painel({ filtros, nichos, bairros }: { filtros: FiltrosPessoais; nichos: string[]; bairros: string[] }) {
  const [origem, setOrigem] = useState(filtros.origem ?? '')
  const [nicho, setNicho] = useState(filtros.nicho ?? '')
  const [bairro, setBairro] = useState(filtros.endereco ?? '')
  const [limpos, setLimpos] = useState(false)
  const [pular, setPular] = useState(true)
  const [resultado, setResultado] = useState<Resultado | null>(null)

  const outros = OUTROS.filter(([campo]) => filtros[campo])
  const efetivos: FiltrosPessoais = {
    ...(origem ? { origem } : {}),
    ...(nicho ? { nicho } : {}),
    ...(bairro ? { endereco: bairro } : {}),
    ...(limpos ? {} : Object.fromEntries(outros.map(([campo]) => [campo, filtros[campo]]))),
  }
  const chave = JSON.stringify(efetivos)

  // Cada consulta só vale enquanto for a mais recente: resposta antiga ou que falhou depois não a sobrescreve.
  useEffect(() => {
    let vigente = true
    lerPaginaLigacaoAcao(JSON.parse(chave) as FiltrosPessoais, 1)
      .then(r => { if (vigente) setResultado({ chave, total: r.ok ? r.total : null }) })
      .catch(() => { if (vigente) setResultado({ chave, total: null }) })
    return () => { vigente = false }
  }, [chave])

  const atual = resultado?.chave === chave ? resultado : null
  const total = atual?.total ?? null

  return <div className={styles.corpo}>
    <DialogHeader>
      <DialogTitle>Começar modo ligação</DialogTitle>
      <DialogDescription>Só entram empresas da sua prospecção que ainda não tiveram contato seu. Você liga, registra e já vai para a próxima.</DialogDescription>
    </DialogHeader>
    <div className={styles.campos}>
      <label>Origem
        <NativeSelect name="origem" value={origem} onChange={e => setOrigem(e.target.value)}>
          <option value="">Google e Banco</option><option value="google">Google</option><option value="banco">Banco</option>
        </NativeSelect>
      </label>
      <label>Nicho
        <NativeSelect name="nicho" value={nicho} onChange={e => { setNicho(e.target.value); setBairro('') }}>
          <option value="">Todos os nichos</option>{nichos.map(n => <option key={n}>{n}</option>)}
        </NativeSelect>
      </label>
      <label>Bairro
        <NativeSelect name="endereco" value={bairro} onChange={e => setBairro(e.target.value)}>
          <option value="">Todos os bairros</option>{bairros.map(b => <option key={b}>{b}</option>)}
        </NativeSelect>
      </label>
    </div>
    {outros.length > 0 && !limpos && <div className={styles.outros}>
      <strong>Também filtrando por:</strong>
      <ul>{outros.map(([campo, rotulo]) => <li key={campo}>{rotulo}: {valorLegivel(campo, filtros[campo]!)}</li>)}</ul>
      <Button type="button" variant="outline" className={styles.limpar} onClick={() => setLimpos(true)}>Limpar estes filtros</Button>
    </div>}
    <label className={styles.pular}>
      <Choice type="checkbox" checked={pular} onChange={e => setPular(e.target.checked)} />Pular empresas sem telefone
    </label>
    <div aria-live="polite">
      {atual === null && <p>Contando empresas…</p>}
      {atual !== null && total === null && <p role="alert">Não foi possível contar as empresas. Tente mudar um filtro.</p>}
      {total !== null && total > 0 && <p>{total} {total === 1 ? 'empresa' : 'empresas'} para ligar, as mais recentes primeiro.</p>}
      {total === 0 && <p>Nenhuma empresa a contatar com esses filtros</p>}
    </div>
    <div className={styles.rodape}>
      {total !== null && total > 0
        ? <BotaoLink href={urlLigacao(efetivos, pular)} onClick={() => descartarRodada(contatoPendente)}>Começar {total} {total === 1 ? 'ligação' : 'ligações'}</BotaoLink>
        : <Button type="button" disabled>{total === 0 ? 'Começar 0 ligações' : 'Começar ligações'}</Button>}
    </div>
  </div>
}
