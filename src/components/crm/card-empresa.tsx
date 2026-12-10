'use client'
import { acaoEmpresa, rotuloSituacao, formatarCnpj, dataEmpresa, MOTIVOS_INDISPONIBILIDADE, type ResumoEmpresa, type ReferenciaEmpresa, type AcaoEmpresa } from '@/src/lib/empresa-visual'
import { Card, CardContent, CardHeader, CardFooter } from '@/src/components/ui/card'
import { Button } from '@/src/components/ui/button'
import { Badge } from '@/src/components/ui/badge'
import styles from './empresa.module.css'
import { textoTentativas } from '@/src/lib/tentativas'
import type { ReactNode } from 'react'
import type { ResumoEmpresaGestor } from '@/src/lib/empresa-visual'
import { TelefonesEmpresa } from './telefones-empresa'

export function CardEmpresa({ empresa: e, aoVer, rotuloVer = 'Ver empresa', aoAcionar, responsavel, acoesAdicionais, acaoBloqueada = false, consultaBloqueada, idAcao }: { empresa: ResumoEmpresa; aoVer: (referencia: ReferenciaEmpresa, gatilho: HTMLButtonElement) => void; rotuloVer?: string; aoAcionar?: (acao: AcaoEmpresa) => void; responsavel?: ResumoEmpresaGestor['responsavel']; acoesAdicionais?: ReactNode; acaoBloqueada?: boolean; consultaBloqueada?: boolean; idAcao?: string }) {
  const acao = aoAcionar ? acaoEmpresa(e) : null
  const mostraTelefones = e.referencia.tipo === 'cadastro' && e.telefones !== undefined && e.situacao !== 'indisponivel' && e.situacao !== 'arquivada'
  return <Card className={styles.card}>
    <CardHeader><h3 className={styles.nome}>{e.nome}</h3><Badge variant={e.situacao === 'cliente' ? 'success' : 'outline'}>{rotuloSituacao(e.situacao)}</Badge>{e.motivoIndisponibilidade && <p className={styles.muted}>{MOTIVOS_INDISPONIBILIDADE[e.motivoIndisponibilidade]}</p>}{mostraTelefones && (e.tentativas ?? 0) >= 1 && <p className={styles.muted}>{textoTentativas(e.tentativas!)}</p>}</CardHeader>
    {mostraTelefones && <CardContent><TelefonesEmpresa variante="compacta" telefones={e.telefones ?? []} contatoNome={e.contatoNome} whatsappConfirmado={e.whatsappConfirmado} /></CardContent>}
    <CardContent><dl className={styles.dados}><div><dt>CNPJ</dt><dd>{formatarCnpj(e.cnpj)}</dd></div><div><dt>CNAE</dt><dd>{e.cnae || 'Não informado'}</dd></div><div><dt>Localização</dt><dd>{[e.bairro, e.cidade, e.uf].filter(Boolean).join(' / ') || 'Não informado'}</dd></div><div><dt>Origem</dt><dd>{e.origens.map(o => ({ google: 'Google', banco: 'Banco', legado: 'Legado' })[o]).join(', ') || 'Não informado'}</dd></div><div><dt>Recebida em</dt><dd>{dataEmpresa(e.recebidaEm)}</dd></div></dl></CardContent>
    {responsavel !== undefined && <CardContent><dl className={styles.dados}><div><dt>Responsável</dt><dd>{responsavel ? <>{responsavel.nome} <Badge variant={responsavel.ativo ? 'outline' : 'warning'}>{responsavel.ativo ? 'Ativo' : 'Inativo'}</Badge></> : 'Sem responsável'}</dd></div></dl></CardContent>}
    <CardFooter className={styles.acoes}><Button type="button" variant="outline" disabled={consultaBloqueada} aria-label={`${rotuloVer}: ${e.nome}`} onClick={evento => aoVer(e.referencia, evento.currentTarget)}>{rotuloVer}</Button>{acao && <Button id={idAcao} type="button" disabled={acaoBloqueada} onClick={() => aoAcionar?.(acao)}>{acao.rotulo}</Button>}{acoesAdicionais}</CardFooter>
  </Card>
}
