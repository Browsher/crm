'use server'
import type { EstadoVenda } from '@/src/lib/venda-envio'
import { lerDestinoVenda } from '@/src/server/vendas/pos-venda'
import { revalidatePath } from 'next/cache'
import { exigir } from '@/src/server/autenticacao/guarda'
import { lerNegociacao, lerTelefonesNegociacao } from '@/src/features/funil/consulta'
import { registrarVenda, mudarEtapa, type Resultado } from '@/src/features/funil/repositorio'
import { validarVenda } from '@/src/features/funil/regras'
import { proximaEtapa } from '@/src/lib/comercial'
import { arquivarSemInteresse, devolverAoFunil } from '@/src/server/atendimento/operacoes'
import { lerAtendimento } from '@/src/server/atendimento/consulta'
import { textoDoMotivo } from '@/src/features/contato/mensagens'
import type { MotivoAtendimento } from '@/src/lib/atendimento'
import type { EstadoAcaoDevolver } from '@/src/lib/funil-arquivo'

export type { EstadoAcaoDevolver } from '@/src/lib/funil-arquivo'
export type EstadoFunil = {ok:boolean;erro?:string;motivo?:MotivoAtendimento;indisponivel?:boolean;repetida?:boolean;atual?:boolean}
function resultado(r:Resultado):EstadoFunil {
  if(r.ok) {
    for(const rota of ['/funil','/carteira','/meu-dia','/gestao','/usuarios']) revalidatePath(rota)
    return {ok:true}
  }
  const mensagens={sem_permissao:'A negociação não está mais disponível para você.',encerrada:'Esta negociação já foi encerrada.',dados_invalidos:'Confira os campos. A data da venda não pode ser futura.',desatualizada:'O atendimento mudou ou está indisponível. Confira a negociação antes de tentar novamente.',chave_reutilizada:'Esta tentativa de venda já foi usada com outros dados. Feche e confira a Carteira.'}
  return {ok:false,erro:mensagens[r.motivo],indisponivel:r.motivo==='sem_permissao'||r.motivo==='encerrada'}
}
export async function detalheAcao(id:string) {const eu=await exigir('vendedor');return lerNegociacao(eu.usuarioId,id)}
export async function telefonesAcao(id:string) {const eu=await exigir('vendedor');return lerTelefonesNegociacao(eu.usuarioId,id)}
export async function vendaAcao(form:FormData):Promise<EstadoVenda> {
  const eu=await exigir('vendedor')
  if(form.get('confirmado')!=='sim')return {ok:false,erro:'Confirme os dados antes de registrar.'}
  const r=validarVenda({valor:String(form.get('valor')??''),data:String(form.get('data')??''),observacao:String(form.get('observacao')??''),chave:String(form.get('chave')??'')})
  if(!r.ok)return {ok:false,erro:r.erro,erroDeCampos:true}
  const id=String(form.get('id')??'')
  const venda=await registrarVenda(eu.usuarioId,id,r.dados)
  if(!venda.ok){
    const resposta=resultado(venda)
    // Essas recusas vêm depois do lookup, serializado pelo lock do vendedor/empresa.
    return {ok:false,erro:resposta.erro!,indisponivel:resposta.indisponivel,recusaConclusiva:['encerrada','desatualizada'].includes(venda.motivo),erroDeCampos:venda.motivo==='dados_invalidos'}
  }
  let leituraDestino:Extract<EstadoVenda,{ok:true}>['leituraDestino']={ok:false,motivo:'leitura_indisponivel'}
  try {leituraDestino=await lerDestinoVenda(eu.usuarioId,r.dados.chave,{tipo:'primeira',negociacaoId:id})}catch{/* A venda já foi confirmada. */}
  let aviso:string|undefined
  try {for(const rota of ['/funil','/carteira','/meu-dia','/gestao','/usuarios'])revalidatePath(rota)}catch{aviso='Venda registrada. Atualize a página para conferir os dados.'}
  return {ok:true,leituraDestino,aviso}
}
export async function etapaAcao(form:FormData):Promise<EstadoFunil> {
  const eu=await exigir('vendedor')
  const anterior=String(form.get('anterior')??''), etapa=String(form.get('etapa')??'')
  if(proximaEtapa(anterior)!==etapa)return {ok:false,erro:'Avance somente para a próxima etapa.'}
  const r=await mudarEtapa(eu.usuarioId,String(form.get('id')??''),etapa,anterior)
  if(!r.ok&&r.motivo==='dados_invalidos')return {ok:false,erro:'Avance somente para a próxima etapa.'}
  return resultado(r)
}
export async function semInteresseAcao(form:FormData):Promise<EstadoFunil> {
  const eu=await exigir('vendedor')
  const empresaId=String(form.get('empresaId')??''), id=String(form.get('id')??''), chave=String(form.get('chave')??''), versao=Number(form.get('versao'))
  const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
  if(![empresaId,id,chave].every(v=>uuid.test(v))||!Number.isInteger(versao)||versao<1) return {ok:false,erro:'Confira a empresa e atualize o Funil antes de continuar.'}
  // A RPC resolve replay autorizado antes da versão. Uma leitura atual nunca
  // veta a confirmação de um envio antigo após retomada ou venda posterior.
  const r=await arquivarSemInteresse(eu.usuarioId,{empresaId,chave,versao},id)
  if(!r.ok)return {ok:false,motivo:r.motivo,erro:textoDoMotivo(r.motivo),indisponivel:r.motivo==='sem_permissao'||r.motivo==='nao_encontrada'}
  const atual=await lerAtendimento(eu.usuarioId,empresaId)
  for(const rota of ['/funil','/fila/sem-interesse','/fila/localizar','/meu-dia','/carteira','/gestao'])revalidatePath(rota)
  return {ok:true,repetida:r.repetida,atual:atual.ok&&atual.empresa.situacao==='sem_interesse'&&atual.empresa.versao===r.versao}
}

export async function devolverFunilAcao(form: FormData): Promise<EstadoAcaoDevolver> {
  const eu = await exigir('vendedor')
  const resultado = await devolverAoFunil(eu.usuarioId, {
    empresaId: String(form.get('empresaId') ?? ''),
    versao: Number(form.get('versao')),
    chave: String(form.get('chave') ?? ''),
  }, String(form.get('negociacaoId') ?? ''))
  if (!resultado.ok) return resultado

  try {
    for (const rota of ['/funil', '/fila/localizar', '/meu-dia', '/carteira', '/gestao']) revalidatePath(rota)
    revalidatePath('/fila/atendimento', 'layout')
  } catch {
    return { ...resultado, aviso: 'Devolução confirmada. Atualize a página para conferir o Funil.' }
  }
  return resultado
}
