import { criarUsuarioComSenha, type BancoDeTeste } from '../integracao/ajuda'
import { vincularEmpresaTeste } from '../integracao/atendimento-fixtures'

function idDe(n: number): string {
  return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
}

// Fatia 2. O CNAE isola a página da Localizar empresas deste vendedor.
export const CNAE_TENTATIVAS = '6612701'
export const TENTATIVAS = {
  // Dois números: o principal e um do cadastro.
  mensagem: { id: idDe(12701), nome: 'Tentativas Mensagem', principal: '11987652101', segundo: '11977772102' },
  riscar: { id: idDe(12702), nome: 'Tentativas Riscar', principal: '11987652103', segundo: '11977772104' },
  hora: { id: idDe(12703), nome: 'Tentativas Hora', principal: '11987652105' },
  // Semeada com "não atendeu" antigo e sem agenda: volta atrasada no Meu dia.
  antiga: { id: idDe(12704), nome: 'Tentativas Antiga', principal: '11987652106' },
}

export async function prepararTentativas(banco: BancoDeTeste) {
  const eu = await criarUsuarioComSenha(banco, 'vendedor', 'tentativase2e', 'Senha-e2e-2026', { pendente: false })
  const empresas = [TENTATIVAS.mensagem, TENTATIVAS.riscar, TENTATIVAS.hora, TENTATIVAS.antiga]
  for (const [i, empresa] of empresas.entries()) {
    await banco.sql('INSERT INTO empresa(id,razao_social,telefone,cnae_principal) VALUES($1,$2,$3,$4)', [empresa.id, empresa.nome, empresa.principal, CNAE_TENTATIVAS])
    await vincularEmpresaTeste(banco, empresa.id, eu.id, 'legado')
    await banco.sql('UPDATE empresa_vinculo SET recebida_em=now()-make_interval(mins=>$2::integer) WHERE empresa_id=$1', [empresa.id, i + 1])
  }
  for (const empresa of [TENTATIVAS.mensagem, TENTATIVAS.riscar]) {
    await banco.sql("INSERT INTO empresa_dados_cadastrais(empresa_id,fonte,coletado_em,telefones) VALUES($1,'CNPJ.biz',now(),$2::jsonb)", [empresa.id, JSON.stringify([empresa.segundo])])
  }
  await banco.sql('ALTER TABLE contato DISABLE TRIGGER contato_auditoria')
  try {
    await banco.sql("INSERT INTO contato(empresa_id,tipo,criado_em,criado_por) VALUES($1,'nao_atendeu','2026-11-20T10:00:00-03:00',$2)", [TENTATIVAS.antiga.id, eu.id])
  } finally { await banco.sql('ALTER TABLE contato ENABLE TRIGGER contato_auditoria') }
}
