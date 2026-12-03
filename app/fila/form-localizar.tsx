'use client'

import { useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/src/components/ui/button'
import { IndicadorPendente } from '@/src/components/ui/indicador-pendente'
import { NativeSelect } from '@/src/components/ui/native-select'
import styles from './central.module.css'

// Antes era um <form> HTML comum: recarregava a página inteira sem retorno no
// botão. Agora navega dentro do app, no molde de localizar/pessoal.tsx. O
// action continua para quem estiver sem JavaScript.
export function FormLocalizar() {
  const router = useRouter()
  const [pendente, iniciar] = useTransition()
  return <form action="/fila/localizar" className={styles.buscaOrigem} onSubmit={evento => {
    evento.preventDefault()
    const params = new URLSearchParams()
    new FormData(evento.currentTarget).forEach((valor, chave) => params.set(chave, String(valor)))
    iniciar(() => router.push('/fila/localizar?' + params))
  }}>
    <label>Origem das empresas<NativeSelect name="origem" defaultValue=""><option value="">Google e banco de empresas</option><option value="google">Buscas no Google</option><option value="banco">Banco de empresas</option><option value="sem_interesse">Sem interesse</option></NativeSelect></label>
    <Button type="submit" aria-busy={pendente}><IndicadorPendente pendente={pendente} />Localizar empresas</Button>
  </form>
}
