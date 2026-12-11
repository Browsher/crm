'use client'
import { useEffect, useEffectEvent, useState } from 'react'
import { dataDoAtalho, type AtalhoRetorno } from '@/src/lib/modo-ligacao'
import type { RascunhoContato } from './rascunho'
import { Button } from '@/src/components/ui/button'
import { Choice } from '@/src/components/ui/choice'
import { Input } from '@/src/components/ui/input'
import { Textarea } from '@/src/components/ui/textarea'

type TipoLigacao = 'nao_atendeu' | 'retornar_depois' | 'sem_interesse' | 'interessado'
const RESULTADOS: { tipo: TipoLigacao; rotulo: string; texto: string }[] = [
  { tipo: 'nao_atendeu', rotulo: 'Não atendeu', texto: 'Liguei, não falei com ninguém' },
  { tipo: 'retornar_depois', rotulo: 'Pediu para ligar depois', texto: 'Falei, ligar em outro momento' },
  { tipo: 'sem_interesse', rotulo: 'Sem interesse', texto: 'Falei, não tem interesse' },
  { tipo: 'interessado', rotulo: 'Tem interesse', texto: 'Falei, quer conversar' },
]
const ATALHOS: { atalho: AtalhoRetorno; rotulo: string }[] = [
  { atalho: 'hoje', rotulo: 'Hoje, mais tarde' },
  { atalho: 'amanha', rotulo: 'Amanhã' },
  { atalho: 'semana', rotulo: 'Em 1 semana' },
]

type Props = {
  atual: RascunhoContato
  alterar: (mudanca: Partial<RascunhoContato>) => void
  congelado: boolean
  idBase: string
}

// O rascunho é o mesmo da Prospecção (todos os resultados, agenda com hora). Aqui só vale o
// que a variante mostra: resultado fora dos quatro é "sem resultado", e agenda escondida não viaja.
// O retorno do modo é só com data, então a hora nunca viaja. Número e canal viajam.
export function rascunhoDaLigacao(r: RascunhoContato): RascunhoContato {
  const semHora = { ...r, proximoPassoHora: '' }
  if (!RESULTADOS.some(x => x.tipo === r.tipo)) return { ...semHora, tipo: '' }
  if (r.tipo === 'nao_atendeu' || r.tipo === 'sem_interesse') return { ...semHora, proximoPasso: '', proximoPassoData: '' }
  return semHora
}

// Teclas 1 a 4 valem fora de campos de texto: dentro deles o número é texto. Radio e checkbox aceitam.
function ehCampoDeTexto(alvo: EventTarget | null): boolean {
  if (!(alvo instanceof HTMLElement)) return false
  if (alvo instanceof HTMLInputElement) return !['radio', 'checkbox'].includes(alvo.type)
  return ['TEXTAREA', 'SELECT'].includes(alvo.tagName) || alvo.isContentEditable
}

// Histórico e ficha abrem por cima do formulário (diálogo ou painel lateral). Tecla lá dentro
// é de quem está lendo o painel, não troca o que já está marcado em "Como foi?".
function dentroDePainel(alvo: EventTarget | null): boolean {
  return alvo instanceof Element && alvo.closest('[role="dialog"], [data-painel-lateral]') !== null
}

export function CamposLigacao({ atual, alterar, congelado, idBase }: Props) {
  const [escolhendoData, setEscolhendoData] = useState(false)
  const [notaAberta, setNotaAberta] = useState(false)
  function escolher(tipo: TipoLigacao) {
    if (tipo === 'retornar_depois') {
      alterar({
        tipo,
        proximoPasso: atual.proximoPasso || 'Ligar de novo',
        proximoPassoData: atual.proximoPassoData || dataDoAtalho('amanha', new Date()),
      })
      return
    }
    if (tipo === 'interessado') { alterar({ tipo }); return }
    // Campos escondidos não viajam: sem interesse recusa próximo passo, e não atendeu não tem.
    alterar({ tipo, proximoPasso: '', proximoPassoData: '' })
  }
  const aoTeclar = useEffectEvent((e: KeyboardEvent) => {
    if (congelado || e.repeat || e.ctrlKey || e.altKey || e.metaKey || ehCampoDeTexto(e.target) || dentroDePainel(e.target) || !/^[1-4]$/.test(e.key)) return
    escolher(RESULTADOS[Number(e.key) - 1].tipo)
  })
  useEffect(() => {
    const ouvir = (e: KeyboardEvent) => aoTeclar(e)
    window.addEventListener('keydown', ouvir)
    return () => window.removeEventListener('keydown', ouvir)
  }, [])

  const comRetorno = atual.tipo === 'retornar_depois' || atual.tipo === 'interessado'
  const hoje = new Date()
  const atalhoMarcado = ATALHOS.find(a => atual.proximoPassoData !== '' && dataDoAtalho(a.atalho, hoje) === atual.proximoPassoData)?.atalho
  const mostrarData = escolhendoData || atual.proximoPassoData !== '' && !atalhoMarcado
  const quandoId = idBase + '-quando'
  return <>
    <fieldset className="grid gap-2">
      {/* As teclas só valem com teclado físico: no celular a dica some, como os números ao lado de cada resultado. */}
      <legend className="mb-2 flex w-full flex-wrap items-baseline justify-between gap-x-4 text-sm font-medium">
        <span>Como foi?</span>
        <span className="hidden text-[13px] font-normal text-muted-foreground md:inline">Atalhos do teclado: 1 a 4</span>
      </legend>
      <div className="grid grid-cols-2 gap-2">
        {RESULTADOS.map((r, i) => <label key={r.tipo} className="flex min-h-11 cursor-pointer items-start gap-3 rounded-md border border-border px-3 py-3 transition-transform active:scale-[.97] has-[:checked]:border-primary has-[:checked]:bg-accent has-[:disabled]:cursor-not-allowed">
          <Choice type="radio" name="tipo" value={r.tipo} className="mt-0.5" disabled={congelado} checked={atual.tipo === r.tipo} onChange={() => escolher(r.tipo)} />
          <span className="grid flex-1 gap-0.5"><span className="font-medium">{r.rotulo}</span><span className="text-sm text-muted-foreground">{r.texto}</span></span>
          <kbd aria-hidden="true" className="hidden rounded border border-border px-1.5 text-xs text-muted-foreground md:inline">{i + 1}</kbd>
        </label>)}
      </div>
    </fieldset>
    {comRetorno && <fieldset className="grid gap-2">
      <legend id={quandoId} className="mb-2 text-sm font-medium">Quando?</legend>
      <div className="flex flex-wrap gap-2">
        {ATALHOS.map(a => <Button key={a.atalho} type="button" size="lg" variant={atalhoMarcado === a.atalho && !escolhendoData ? 'default' : 'outline'} aria-pressed={atalhoMarcado === a.atalho && !escolhendoData} disabled={congelado}
          onClick={() => { setEscolhendoData(false); alterar({ proximoPassoData: dataDoAtalho(a.atalho, new Date()) }) }}>{a.rotulo}</Button>)}
        <Button type="button" size="lg" variant={mostrarData ? 'default' : 'outline'} aria-pressed={mostrarData} disabled={congelado} onClick={() => setEscolhendoData(true)}>Escolher data</Button>
      </div>
      {mostrarData && <Input type="date" name="proximoPassoData" aria-labelledby={quandoId} value={atual.proximoPassoData} readOnly={congelado} onChange={e => alterar({ proximoPassoData: e.target.value })} />}
    </fieldset>}
    {comRetorno && <label className="grid gap-1 text-sm font-medium">O que fazer no retorno<Input name="proximoPasso" value={atual.proximoPasso} maxLength={2000} readOnly={congelado} onChange={e => alterar({ proximoPasso: e.target.value })} /></label>}
    {notaAberta || atual.nota !== ''
      ? <Textarea aria-label="Nota" name="nota" rows={3} maxLength={2000} autoFocus={notaAberta} readOnly={congelado} value={atual.nota} onChange={e => alterar({ nota: e.target.value })} />
      : <Button type="button" variant="ghost" size="lg" className="self-start" disabled={congelado} onClick={() => setNotaAberta(true)}>Adicionar nota</Button>}
  </>
}
