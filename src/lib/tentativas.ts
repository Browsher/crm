// Espelho em TypeScript da regra do banco (0065, dia_util_somar). O teste de integração
// tentar-de-novo.test.ts confere que os dois dão a mesma data. Sem feriados: dívida registrada.
export const DIAS_TENTAR_DE_NOVO = { nao_atendeu: 2, mensagem_enviada: 1 } as const
export type TipoTentarDeNovo = keyof typeof DIAS_TENTAR_DE_NOVO

// Datas civis YYYY-MM-DD. A partir de sábado ou domingo, o primeiro dia útil conta como 1.
export function somarDiasUteis(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`)
  let faltam = dias
  while (faltam > 0) {
    d.setUTCDate(d.getUTCDate() + 1)
    const semana = d.getUTCDay()
    if (semana !== 0 && semana !== 6) faltam--
  }
  return d.toISOString().slice(0, 10)
}

export function dataTentarDeNovo(dataTentativa: string, tipo: TipoTentarDeNovo): string {
  return somarDiasUteis(dataTentativa, DIAS_TENTAR_DE_NOVO[tipo])
}

export function textoTentativas(n: number): string {
  return n === 1 ? '1 tentativa' : `${n} tentativas`
}

export function dataCurta(data: string): string {
  const [, mes, dia] = data.split('-')
  return `${dia}/${mes}`
}

export function dataHoraCurta(data: string, hora: string | null): string {
  return hora ? `${dataCurta(data)} às ${hora}` : dataCurta(data)
}
