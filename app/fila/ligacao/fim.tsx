'use client'
import { useLayoutEffect, useRef } from 'react'
import { BotaoLink } from '@/src/components/ui/botao-link'
import { Button } from '@/src/components/ui/button'
import styles from './ligacao.module.css'

type Props = {
  registradas: number
  puladas: number
  semTelefone: number
  aoRecomecar: () => void
  hrefVoltar: string
  // Chegando aqui por Registrar ou Pular, o foco vem para o título; ao abrir a página, fica onde está.
  focarTitulo?: boolean
}

// As sem telefone não voltam no recomeço: só as puladas.
export function FimDaRodada({ registradas, puladas, semTelefone, aoRecomecar, hrefVoltar, focarTitulo = false }: Props) {
  const titulo = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => { if (focarTitulo) titulo.current?.focus() }, [focarTitulo])
  return <div className={styles.estado}>
    <h2 ref={titulo} tabIndex={-1}>Você ligou para todas as empresas desta rodada</h2>
    <dl className={styles.contagens}>
      <div><dt>Registradas</dt><dd>{registradas}</dd></div>
      <div><dt>Puladas</dt><dd>{puladas}</dd></div>
      <div><dt>Puladas sem telefone</dt><dd>{semTelefone}</dd></div>
    </dl>
    <div className={styles.acoesFim}>
      {puladas > 0 && <Button type="button" size="lg" onClick={aoRecomecar}>Recomeçar com as puladas</Button>}
      <BotaoLink href={hrefVoltar} variant="outline" size="lg">Voltar para Localizar</BotaoLink>
    </div>
  </div>
}
