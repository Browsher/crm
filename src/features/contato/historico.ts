import { comoUsuario } from '../../server/db/como-usuario'
import type { CanalContato } from '../../lib/atendimento'
import type { MotivoRisco } from '../../lib/telefone'
import type { Falha } from './repositorio'

export type Contato = {
  id: string
  tipo: string
  natureza?: 'contato' | 'atividade_sem_ligacao' | 'venda'
  nota: string | null
  proximoPasso: string | null
  proximoPassoData: string | null
  // Fatia 2 (0065). Opcionais para quem monta o contato à mão; lerHistorico preenche.
  proximoPassoHora?: string | null
  telefone?: string | null
  canal?: CanalContato | null
  criadoEm: Date
  autor: string | null
  venda?: { centavos: string; data: string }
}

// Marcação de número (riscado ou desfeito). Fica fora de `contatos` para que
// contatos[0] continue sendo o último atendimento (última nota, último contato).
export type MarcacaoTelefone = { id: string; telefone: string; acao: 'marcou' | 'desfez'; motivo: MotivoRisco | null; criadoEm: Date; autor: string | null }

export type ResultadoHistorico = { ok: true; contatos: Contato[]; marcacoes: MarcacaoTelefone[] } | Falha

type LinhaCrua = {
  id: string
  tipo: string
  nota: string | null
  proximo_passo: string | null
  proximo_passo_data: string | null
  proximo_passo_hora: string | null
  telefone: string | null
  canal: CanalContato | null
  criado_em: Date
  autor: string | null
  venda_centavos: string | null
  venda_data: string | null
}

// A RLS já filtra: quem não lê a empresa não lê o contato, e o resultado é
// lista vazia, não erro.
//
// `criado_em DESC, id DESC` é a ordem do índice, com desempate estável pelo
// mesmo motivo do `e.id ASC` da fila: `criado_em` vem de now(), que é o
// instante de início da transação, e ordem sem terceira chave vira sorteio
// quando há empate.
//
// `to_char` na data: `date` chega no pg como string em alguns caminhos e como
// Date em outros. Converter no SQL tira a ambiguidade do TypeScript, e nenhuma
// comparação de data acontece aqui.
//
// `usuario_publico`, não `usuario`: `usuario_ler` é
// `pode_ler() AND (id = usuario_atual() OR eh_gestor())`, então o vendedor B
// não lê a linha do vendedor A e o LEFT JOIN devolveria autor nulo — o
// histórico mostrava "sistema" no contato de um colega. A view expõe id e nome
// e nada mais.
const SQL = `SELECT c.id::text, c.tipo, c.nota, c.proximo_passo,
                    to_char(c.proximo_passo_data, 'YYYY-MM-DD') AS proximo_passo_data,
                    to_char(c.proximo_passo_hora, 'HH24:MI') AS proximo_passo_hora, c.telefone, c.canal,
                    c.criado_em, u.nome AS autor, NULL::text AS venda_centavos, NULL::text AS venda_data
               FROM contato c
               LEFT JOIN usuario_publico u ON u.id = c.criado_por
              WHERE c.empresa_id = $1
              UNION ALL
              SELECT 'venda:' || v.id::text, 'venda_registrada', v.observacao, NULL, NULL, NULL, NULL, NULL,
                     v.criada_em, u.nome, v.valor_centavos::text, to_char(v.data, 'YYYY-MM-DD')
                FROM venda v LEFT JOIN usuario_publico u ON u.id=v.autor_id
               WHERE v.empresa_id=$1
              ORDER BY criado_em DESC, id DESC`

const SQL_MARCACOES = `SELECT m.id::text, m.telefone, m.acao, m.motivo, m.criado_em, u.nome AS autor
                         FROM telefone_marcacao m LEFT JOIN usuario_publico u ON u.id = m.criado_por
                        WHERE m.empresa_id = $1 ORDER BY m.criado_em DESC, m.id DESC`

export async function lerHistorico(usuarioId: string, empresaId: string): Promise<ResultadoHistorico> {
  try {
    return await comoUsuario(usuarioId, async (executar) => {
      const r = await executar<LinhaCrua>(SQL, [empresaId])
      const m = await executar<{ id: string; telefone: string; acao: 'marcou' | 'desfez'; motivo: MotivoRisco | null; criado_em: Date; autor: string | null }>(SQL_MARCACOES, [empresaId])
      return {
        ok: true as const,
        contatos: r.linhas.map((l) => ({
          id: l.id,
          tipo: l.tipo,
          natureza: l.venda_centavos != null ? 'venda' : l.tipo === 'nao_liguei' ? 'atividade_sem_ligacao' : 'contato',
          nota: l.nota,
          proximoPasso: l.proximo_passo,
          proximoPassoData: l.proximo_passo_data,
          proximoPassoHora: l.proximo_passo_hora,
          telefone: l.telefone,
          canal: l.canal,
          criadoEm: l.criado_em,
          autor: l.autor,
          ...(l.venda_centavos != null && l.venda_data != null ? {venda:{centavos:l.venda_centavos,data:l.venda_data}} : {}),
        })),
        marcacoes: m.linhas.map(l => ({ id: l.id, telefone: l.telefone, acao: l.acao, motivo: l.motivo, criadoEm: l.criado_em, autor: l.autor })),
      }
    })
  } catch (erro) {
    if ((erro as { code?: string })?.code === '42501') return { ok: false, motivo: 'sem_permissao' }
    throw erro
  }
}
