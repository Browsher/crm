import { criarUsuarioComSenha, type BancoDeTeste } from '../integracao/ajuda'
import { vincularEmpresaTeste } from '../integracao/atendimento-fixtures'

function idDe(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

// Uma página da Localizar empresas, nesta ordem: A (a contatar, 2 telefones), B (em negociação),
// C (a contatar), D (em atendimento). O CNAE isola a página dos outros cenários deste vendedor.
export const CNAE_LIGACAO = '6612601'
export const LIGACAO = {
  a: { id: idDe(12601), nome: 'Ligação Rápida A' },
  b: { id: idDe(12602), nome: 'Ligação Rápida B' },
  c: { id: idDe(12603), nome: 'Ligação Rápida C' },
  d: { id: idDe(12604), nome: 'Ligação Rápida D' },
}
// A próxima muda entre abrir o painel e clicar: E aberta, F vai para o Funil por fora.
export const CNAE_LIGACAO_MUDOU = '6612602'
export const LIGACAO_MUDOU = {
  e: { id: idDe(12605), nome: 'Ligação Rápida E' },
  f: { id: idDe(12606), nome: 'Ligação Rápida F' },
}
// Cliente da Carteira com retorno hoje no Meu dia.
export const LIGACAO_CLIENTE = { id: idDe(12607), nome: 'Ligação Rápida Cliente', contato: 'Marta Compras', nota: 'Pediu orçamento de vinte caixas' }

export async function prepararLigacaoRapida(banco: BancoDeTeste) {
  const eu = await criarUsuarioComSenha(banco, 'vendedor', 'ligacaoe2e', 'Senha-e2e-2026', { pendente: false })
  const pagina = [
    [LIGACAO.a, CNAE_LIGACAO, '11987651201', 1],
    [LIGACAO.b, CNAE_LIGACAO, '11987651202', 2],
    [LIGACAO.c, CNAE_LIGACAO, '11987651203', 3],
    [LIGACAO.d, CNAE_LIGACAO, '11987651204', 4],
    [LIGACAO_MUDOU.e, CNAE_LIGACAO_MUDOU, '11987651205', 5],
    [LIGACAO_MUDOU.f, CNAE_LIGACAO_MUDOU, '11987651206', 6],
  ] as const
  for (const [empresa, cnae, telefone, posicao] of pagina) {
    await banco.sql('INSERT INTO empresa(id,razao_social,telefone,cnae_principal) VALUES($1,$2,$3,$4)', [empresa.id, empresa.nome, telefone, cnae])
    await vincularEmpresaTeste(banco, empresa.id, eu.id, 'legado')
    // A lista é por data de entrada, mais recente primeiro: A entra por último.
    await banco.sql("UPDATE empresa_vinculo SET recebida_em=now()-make_interval(mins=>$2::integer) WHERE empresa_id=$1", [empresa.id, posicao])
  }
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"1133330001\"]')", [LIGACAO.a.id])
  await banco.sql("INSERT INTO negociacao(empresa_id,vendedor_id,etapa) VALUES($1,$2,'em_negociacao')", [LIGACAO.b.id, eu.id])
  await banco.sql('UPDATE empresa_vinculo SET iniciada_em=now() WHERE empresa_id=ANY($1::uuid[])', [[LIGACAO.d.id, LIGACAO_MUDOU.e.id]])

  const cliente = LIGACAO_CLIENTE
  await banco.sql('INSERT INTO empresa(id,razao_social,telefone,contato_nome) VALUES($1,$2,$3,$4)', [cliente.id, cliente.nome, '11987651207', cliente.contato])
  await vincularEmpresaTeste(banco, cliente.id, eu.id, 'legado')
  await banco.sql('INSERT INTO empresa_fila(empresa_id,vendedor_id) VALUES($1,$2)', [cliente.id, eu.id])
  await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),'[\"1133330007\"]')", [cliente.id])
  await banco.sql("INSERT INTO venda(empresa_id,autor_id,data,valor_centavos,chave) VALUES($1,$2,(now() AT TIME ZONE 'America/Sao_Paulo')::date,100,gen_random_uuid())", [cliente.id, eu.id])
  await banco.sql(`INSERT INTO contato(empresa_id,tipo,nota,proximo_passo,proximo_passo_data)
    VALUES($1,'acompanhamento',$2,'Ligar para fechar o pedido',(now() AT TIME ZONE 'America/Sao_Paulo')::date)`, [cliente.id, cliente.nota])
  await banco.sql(`UPDATE empresa_vinculo v SET agenda_contato_id=(SELECT c.id FROM contato c WHERE c.empresa_id=v.empresa_id AND c.proximo_passo_data IS NOT NULL
    ORDER BY c.criado_em DESC,c.id DESC LIMIT 1) WHERE v.empresa_id=$1`, [cliente.id])
}
