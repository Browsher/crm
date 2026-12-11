import { criarUsuarioComSenha, type BancoDeTeste } from '../integracao/ajuda'
import { vincularEmpresaTeste } from '../integracao/atendimento-fixtures'

function idDe(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

// Um vendedor só para o modo ligação: a rodada dele não divide empresas com outros cenários.
// Ids na faixa 128xx: a 127xx é da fatia 2 (dados-tentativas.ts).
// Na prospecção, pelo Google, todas no nicho Restaurantes, nesta ordem de entrada (mais recente
// primeiro): A (a contatar, 2 telefones), B (a contatar, sem telefone), C (a contatar),
// D (em atendimento, nunca entra no modo).
export const MODO_LIGACAO_EMAIL = 'modoligacaoe2e@teste.local'
export const NICHO_MODO_LIGACAO = 'Restaurantes'
export const MODO_LIGACAO = {
  a: { id: idDe(12801), nome: 'Modo Ligação A' },
  b: { id: idDe(12802), nome: 'Modo Ligação B' },
  c: { id: idDe(12803), nome: 'Modo Ligação C' },
  d: { id: idDe(12804), nome: 'Modo Ligação D' },
}
const PLANEJAMENTO = idDe(12810)

export async function prepararModoLigacao(banco: BancoDeTeste) {
  const eu = await criarUsuarioComSenha(banco, 'vendedor', 'modoligacaoe2e', 'Senha-e2e-2026', { pendente: false })
  await banco.sql(`INSERT INTO google_planejamento(id,vendedor_id,dia,nicho,bairro,cidade,uf,estado)
    VALUES($1,$2,'2026-12-07',$3,'Centro','São Paulo','SP','concluido')`, [PLANEJAMENTO, eu.id, NICHO_MODO_LIGACAO])
  const empresas = [
    [MODO_LIGACAO.a, '11987651301', 1],
    [MODO_LIGACAO.b, null, 2],
    [MODO_LIGACAO.c, '11987651303', 3],
    [MODO_LIGACAO.d, '11987651304', 4],
  ] as const
  for (const [empresa, telefone, posicao] of empresas) {
    // Como numa entrega do Google: a exclusividade vem junto, no mesmo comando, e é ela que
    // deixa o banco aceitar B sem telefone (empresa_telefone_origem confere no fim da transação).
    await banco.sql(`WITH nova AS (INSERT INTO empresa(id,razao_social,telefone) VALUES($1,$2,$3) RETURNING id)
      INSERT INTO google_exclusividade(empresa_id,vendedor_id,planejamento_id) SELECT id,$4,$5 FROM nova`,
    [empresa.id, empresa.nome, telefone, eu.id, PLANEJAMENTO])
    await vincularEmpresaTeste(banco, empresa.id, eu.id, 'google')
    // A entrada é a entrega do Google, mais recente primeiro: A entra por último.
    // Os dados da entrega não trazem telefone, para B seguir sem nenhum.
    await banco.sql(`INSERT INTO google_resultado(planejamento_id,indice,empresa_id,dados,situacao,entregue_em)
      VALUES($1,$2,$3,$4,'entregue',now()-make_interval(mins=>$2::integer))`,
    [PLANEJAMENTO, posicao, empresa.id, JSON.stringify({ nome_fantasia: empresa.nome, bairro: 'Centro', cidade: 'São Paulo', uf: 'SP' })])
  }
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"1133330011\"]')", [MODO_LIGACAO.a.id])
  await banco.sql('UPDATE empresa_vinculo SET iniciada_em=now() WHERE empresa_id=$1', [MODO_LIGACAO.d.id])
}
