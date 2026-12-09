-- ver docs/db/0064.md
BEGIN;
CREATE FUNCTION empresa_telefones_lista(p_empresa uuid,p_vendedor uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH brutos AS (
    SELECT 1 fonte,0::bigint entrega,0::bigint posicao,e.telefone numero FROM public.empresa e WHERE e.id=p_empresa
    UNION ALL
    SELECT 2,0,t.posicao,t.numero FROM public.empresa_dados_cadastrais d
    CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(d.telefones)='array' THEN d.telefones ELSE '[]'::jsonb END) WITH ORDINALITY t(numero,posicao)
    WHERE d.empresa_id=p_empresa
    UNION ALL
    SELECT 3,g.ordem,t.posicao,t.numero FROM (
      SELECT r.dados,row_number() OVER (ORDER BY r.entregue_em DESC,r.id) ordem
      FROM public.google_resultado r JOIN public.google_planejamento p ON p.id=r.planejamento_id
      WHERE r.empresa_id=p_empresa AND r.situacao='entregue' AND p.vendedor_id=p_vendedor
    ) g CROSS JOIN LATERAL (
      SELECT g.dados->>'telefone',0::bigint
      UNION ALL
      SELECT x.numero,x.posicao FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(g.dados->'telefones')='array' THEN g.dados->'telefones' ELSE '[]'::jsonb END) WITH ORDINALITY x(numero,posicao)
    ) t(numero,posicao)
  ), digitos AS (
    SELECT fonte,entrega,posicao,regexp_replace(numero,'\D','','g') numero FROM brutos WHERE numero IS NOT NULL
  ), normalizados AS (
    SELECT fonte,entrega,posicao,CASE WHEN length(numero) IN (12,13) AND left(numero,2)='55' THEN substr(numero,3) ELSE numero END numero FROM digitos
  ), unicos AS (
    SELECT DISTINCT ON (numero) numero,fonte,entrega,posicao FROM normalizados
    WHERE length(numero) IN (10,11) ORDER BY numero,fonte,entrega,posicao
  )
  SELECT coalesce(jsonb_agg(numero ORDER BY fonte,entrega,posicao),'[]'::jsonb) FROM unicos;
$$;
REVOKE EXECUTE ON FUNCTION empresa_telefones_lista(uuid,uuid) FROM PUBLIC;

CREATE FUNCTION empresa_whatsapp_confirmado(p_empresa uuid,p_vendedor uuid) RETURNS text
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT c.numero FROM (
    SELECT CASE WHEN length(d.numero) IN (12,13) AND left(d.numero,2)='55' THEN substr(d.numero,3) ELSE d.numero END numero,r.entregue_em,r.id
    FROM public.google_resultado r JOIN public.google_planejamento p ON p.id=r.planejamento_id
    CROSS JOIN LATERAL (SELECT regexp_replace(r.dados->>'telefone','\D','','g') numero) d
    WHERE r.empresa_id=p_empresa AND r.situacao='entregue' AND p.vendedor_id=p_vendedor
      AND ('whatsapp'=ANY(r.canais_verificados) OR (r.lote_id IS NULL AND r.dados->>'validado'='true'))
  ) c WHERE length(c.numero) IN (10,11) ORDER BY c.entregue_em DESC,c.id LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION empresa_whatsapp_confirmado(uuid,uuid) FROM PUBLIC;

CREATE OR REPLACE FUNCTION empresa_resumos_base(p_empresas uuid[]) RETURNS TABLE(empresa_id uuid,dados jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH alvos AS MATERIALIZED (
    SELECT e.id AS empresa_id,v.vendedor_id,e.cnpj FROM public.empresa e LEFT JOIN public.empresa_vinculo v ON v.empresa_id=e.id WHERE e.id=ANY(p_empresas)
  ), estados AS MATERIALIZED (
    SELECT empresa_id,public.empresa_atendimento_motivo(empresa_id) AS motivo FROM alvos
  ), banco AS MATERIALIZED (
    SELECT DISTINCT ON (b.usuario_id,item->>'cnpj') b.usuario_id,item->>'cnpj' cnpj,
      nullif(item->>'bairro','') bairro,nullif(item->>'cidade','') cidade,nullif(item->>'uf','') uf
    FROM public.busca_empresa b JOIN (SELECT DISTINCT vendedor_id FROM alvos WHERE vendedor_id IS NOT NULL) donos ON donos.vendedor_id=b.usuario_id
    CROSS JOIN LATERAL jsonb_array_elements(b.empresas) item
    WHERE EXISTS(SELECT 1 FROM alvos a WHERE a.vendedor_id=b.usuario_id AND a.cnpj=item->>'cnpj') AND b.estado='concluida' AND nullif(item->>'cnpj','') IS NOT NULL
      AND coalesce(nullif(item->>'bairro',''),nullif(item->>'cidade',''),nullif(item->>'uf','')) IS NOT NULL
    ORDER BY b.usuario_id,item->>'cnpj',b.criado_em DESC,b.id DESC
  )
  SELECT e.id,jsonb_build_object(
    'referencia',jsonb_build_object('tipo','cadastro','empresaId',e.id),'id',e.id,
    'nome',coalesce(e.nome_fantasia,e.razao_social,'Não informado'),'cnpj',e.cnpj,'cnae',e.cnae_principal,'atividade',NULL,
    'bairro',coalesce(c.bairro,d.bairro,g.bairro,banco.bairro),'cidade',coalesce(c.localidade,d.cidade,g.cidade,banco.cidade),
    'uf',coalesce(c.uf::text,d.uf,g.uf,banco.uf),
    'origens',coalesce((SELECT jsonb_agg(origem ORDER BY origem) FROM (
      SELECT v.origem_inicial origem WHERE v.origem_inicial IS NOT NULL
      UNION SELECT 'google' WHERE EXISTS (SELECT 1 FROM public.google_resultado r JOIN public.google_planejamento p ON p.id=r.planejamento_id WHERE r.empresa_id=e.id AND r.situacao='entregue' AND p.vendedor_id=v.vendedor_id)
      UNION SELECT 'banco' WHERE EXISTS (SELECT 1 FROM public.busca_empresa b JOIN public.grupo_importacao_empresa ge ON ge.grupo_id=b.grupo_id WHERE ge.empresa_id=e.id AND b.usuario_id=v.vendedor_id AND b.estado='concluida')
    ) o),'[]'::jsonb),
    'recebidaEm',v.recebida_em,'versao',v.versao,
    'negociacaoId',n.id,
    'situacao',CASE WHEN EXISTS(SELECT 1 FROM public.empresa_arquivo WHERE empresa_id=e.id) THEN 'arquivada' WHEN estado.motivo IS NOT NULL THEN 'indisponivel'
      WHEN v.arquivada_em IS NOT NULL THEN 'sem_interesse'
      WHEN f.vendedor_id=v.vendedor_id AND public.empresa_cliente(e.id) THEN 'cliente'
      WHEN n.id IS NOT NULL THEN n.etapa
      WHEN v.iniciada_em IS NOT NULL OR f.vendedor_id=v.vendedor_id THEN 'atendimento' ELSE 'a_contatar' END,
    'motivoIndisponibilidade',estado.motivo,
    'telefones',CASE WHEN public.eh_gestor() OR v.vendedor_id=public.usuario_atual() THEN public.empresa_telefones_lista(e.id,v.vendedor_id) ELSE '[]'::jsonb END,
    'contatoNome',CASE WHEN public.eh_gestor() OR v.vendedor_id=public.usuario_atual() THEN nullif(e.contato_nome,'') ELSE NULL END,
    'whatsappConfirmado',CASE WHEN public.eh_gestor() OR v.vendedor_id=public.usuario_atual() THEN public.empresa_whatsapp_confirmado(e.id,v.vendedor_id) ELSE NULL END)
  FROM alvos a JOIN estados estado ON estado.empresa_id=a.empresa_id JOIN public.empresa e ON e.id=a.empresa_id LEFT JOIN public.empresa_vinculo v ON v.empresa_id=e.id
  LEFT JOIN public.empresa_fila f ON f.empresa_id=e.id LEFT JOIN public.empresa_dados_cadastrais d ON d.empresa_id=e.id
  LEFT JOIN public.cep c ON c.cep=e.cep
  LEFT JOIN public.negociacao n ON n.empresa_id=e.id AND n.vendedor_id=v.vendedor_id AND n.encerrada_em IS NULL
  LEFT JOIN LATERAL (SELECT nullif(r.dados->>'bairro','') bairro,nullif(r.dados->>'cidade','') cidade,nullif(r.dados->>'uf','') uf
    FROM public.google_resultado r JOIN public.google_planejamento p ON p.id=r.planejamento_id
    WHERE r.empresa_id=e.id AND r.situacao='entregue' AND p.vendedor_id=v.vendedor_id
      AND coalesce(nullif(r.dados->>'bairro',''),nullif(r.dados->>'cidade',''),nullif(r.dados->>'uf','')) IS NOT NULL
    ORDER BY r.entregue_em DESC,r.id LIMIT 1) g ON true
  LEFT JOIN banco ON banco.cnpj=e.cnpj AND banco.usuario_id=v.vendedor_id;
$$;
REVOKE EXECUTE ON FUNCTION empresa_resumos_base(uuid[]) FROM PUBLIC;

CREATE OR REPLACE FUNCTION prospeccao_pessoal(p jsonb DEFAULT '{}'::jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_eu uuid := public.usuario_atual(); v_resultado jsonb; v_pagina integer;
BEGIN
  IF NOT public.pode_ler() OR NOT EXISTS (SELECT 1 FROM public.usuario WHERE id=v_eu AND papel='vendedor') THEN
    RAISE EXCEPTION 'sem permissao' USING ERRCODE='42501';
  END IF;
  IF p IS NULL OR jsonb_typeof(p)<>'object' OR (p-ARRAY['origem','nicho','endereco','nome','cnpj','cnae','uf','cidade','cep','disponibilidade','porte','aberturaDe','aberturaAte','pagina'])<>'{}'::jsonb
    OR EXISTS (SELECT 1 FROM jsonb_each(p) j WHERE jsonb_typeof(j.value)<>'string' OR length(j.value#>>'{}')>200 OR j.value#>>'{}' ~ '[[:cntrl:]]' OR j.value#>>'{}' ~ U&'[\0080-\009F]')
    OR coalesce(p->>'origem','') NOT IN ('','google','banco')
    OR coalesce(p->>'disponibilidade','') NOT IN ('','disponivel','comigo','sem_interesse')
    OR coalesce(p->>'porte','') NOT IN ('','MEI','ME','EPP','DEMAIS','sem')
    OR coalesce(nullif(p->>'pagina',''),'1') !~ '^[0-9]{1,5}$'
    OR (coalesce(p->>'cnpj','')<>'' AND p->>'cnpj' !~ '^[0-9]{14}$')
    OR (coalesce(p->>'cnae','')<>'' AND p->>'cnae' !~ '^[0-9]{7}$')
    OR (coalesce(p->>'cep','')<>'' AND p->>'cep' !~ '^[0-9]{8}$')
    OR (coalesce(p->>'uf','')<>'' AND p->>'uf' !~ '^[A-Z]{2}$')
    OR EXISTS (SELECT 1 FROM jsonb_each_text(p) j WHERE j.key IN ('aberturaDe','aberturaAte') AND j.value<>'' AND j.value !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$') THEN
    RAISE EXCEPTION 'filtros invalidos' USING ERRCODE='22023';
  END IF;
  v_pagina := coalesce(nullif(p->>'pagina',''),'1')::integer;
  IF v_pagina NOT BETWEEN 1 AND 10000 OR (nullif(p->>'aberturaDe','') IS NOT NULL AND nullif(p->>'aberturaAte','') IS NOT NULL AND (p->>'aberturaDe')::date>(p->>'aberturaAte')::date) THEN
    RAISE EXCEPTION 'filtros invalidos' USING ERRCODE='22023';
  END IF;
  WITH projecoes AS MATERIALIZED (
    SELECT r.empresa_id,r.dados FROM public.empresa_atendimento_resumos(v_eu) r
    JOIN public.empresa_vinculo v ON v.empresa_id=r.empresa_id
    WHERE NOT EXISTS(SELECT 1 FROM public.empresa_arquivo WHERE empresa_id=v.empresa_id) AND v.vendedor_id=v_eu AND (CASE WHEN p->>'disponibilidade'='sem_interesse' THEN v.arquivada_em IS NOT NULL ELSE v.arquivada_em IS NULL END)
  ), fontes AS MATERIALIZED (
    SELECT r.empresa_id, 'google'::text origem, coalesce(x.snapshot->>'nicho',g.snapshot->>'nicho',g.nicho) nicho,
      r.entregue_em entrada, NULL::text grupo_origem
    FROM public.google_resultado r JOIN public.google_planejamento g ON g.id=r.planejamento_id
    LEFT JOIN public.google_execucao x ON x.pedido_id=g.id
    WHERE g.vendedor_id=v_eu AND r.situacao='entregue' AND r.empresa_id IS NOT NULL
    UNION ALL
    SELECT ge.empresa_id,'banco',coalesce(nullif(b.filtros->>'palavra',''),nullif(b.filtros->>'cnae',''),b.nome),
      b.criado_em,g.nome
    FROM public.busca_empresa b JOIN public.grupo_importacao g ON g.id=b.grupo_id
    JOIN public.grupo_importacao_empresa ge ON ge.grupo_id=b.grupo_id
    WHERE b.usuario_id=v_eu AND b.estado='concluida'
    UNION ALL
    SELECT v.empresa_id,v.origem_inicial,'Cadastro existente',v.recebida_em,NULL::text
    FROM public.empresa_vinculo v WHERE v.vendedor_id=v_eu
      AND NOT EXISTS (SELECT 1 FROM public.google_resultado r JOIN public.google_planejamento g ON g.id=r.planejamento_id WHERE r.empresa_id=v.empresa_id AND r.situacao='entregue' AND g.vendedor_id=v_eu)
      AND NOT EXISTS (SELECT 1 FROM public.busca_empresa b JOIN public.grupo_importacao_empresa ge ON ge.grupo_id=b.grupo_id WHERE ge.empresa_id=v.empresa_id AND b.usuario_id=v_eu AND b.estado='concluida')
  ), vinculos AS MATERIALIZED (
    SELECT s.*,r.dados FROM fontes s JOIN projecoes r ON r.empresa_id=s.empresa_id
  ), vinculadas AS MATERIALIZED (
    SELECT v.*,concat_ws(' · ',nullif(v.dados->>'bairro',''),nullif(concat_ws('/',nullif(v.dados->>'cidade',''),nullif(v.dados->>'uf','')),'')) regiao
    FROM vinculos v
  ), escolhidos AS MATERIALIZED (
    SELECT v.* FROM vinculadas v WHERE (coalesce(p->>'origem','')='' OR v.origem=p->>'origem') AND (coalesce(p->>'nicho','')='' OR v.nicho=p->>'nicho')
  ), elegiveis AS MATERIALIZED (
    SELECT DISTINCT empresa_id FROM escolhidos v WHERE coalesce(p->>'endereco','')='' OR v.regiao=p->>'endereco'
  ), unicas AS MATERIALIZED (
    SELECT v.empresa_id,array_agg(DISTINCT v.origem ORDER BY v.origem) origens,array_agg(DISTINCT v.nicho ORDER BY v.nicho) nichos,
      coalesce(array_agg(DISTINCT v.regiao ORDER BY v.regiao) FILTER (WHERE v.regiao<>''),'{}'::text[]) regioes,min(v.entrada) entrada,
      (array_agg(v.grupo_origem ORDER BY v.entrada,v.grupo_origem) FILTER (WHERE v.grupo_origem IS NOT NULL))[1] grupo_origem
    FROM vinculadas v JOIN elegiveis el ON el.empresa_id=v.empresa_id GROUP BY v.empresa_id
  ), resumo AS MATERIALIZED (
    SELECT e.id,coalesce(e.nome_fantasia,e.razao_social,'Empresa sem nome') nome,e.cnpj,e.cnae_principal cnae,e.cep,d.porte,d.data_abertura abertura,
      s.dados->>'bairro' bairro,s.dados->>'cidade' cidade,s.dados->>'uf' uf,s.dados->'origens' origens,u.nichos,u.regioes,u.entrada,u.grupo_origem AS "grupoOrigem",
      s.dados->>'situacao' situacao,s.dados->'referencia' referencia,s.dados->>'atividade' atividade,
      (s.dados->>'versao')::integer versao,(s.dados->>'negociacaoId')::uuid AS "negociacaoId",
      s.dados->>'recebidaEm' AS "recebidaEm",s.dados->>'motivoIndisponibilidade' AS "motivoIndisponibilidade",
      s.dados->'telefones' telefones,s.dados->>'contatoNome' AS "contatoNome",s.dados->>'whatsappConfirmado' AS "whatsappConfirmado"
    FROM unicas u JOIN public.empresa e ON e.id=u.empresa_id
    LEFT JOIN public.empresa_dados_cadastrais d ON d.empresa_id=e.id
    JOIN projecoes s ON s.empresa_id=e.id
  ), filtradas AS MATERIALIZED (
    SELECT r.* FROM resumo r WHERE (coalesce(p->>'nome','')='' OR strpos(public.sem_acento(r.nome),public.sem_acento(p->>'nome'))>0)
      AND (coalesce(p->>'cnpj','')='' OR r.cnpj=p->>'cnpj') AND (coalesce(p->>'cnae','')='' OR r.cnae=p->>'cnae')
      AND (coalesce(p->>'uf','')='' OR r.uf=p->>'uf') AND (coalesce(p->>'cidade','')='' OR strpos(public.sem_acento(r.cidade),public.sem_acento(p->>'cidade'))>0)
      AND (coalesce(p->>'cep','')='' OR r.cep=p->>'cep') AND (coalesce(p->>'porte','')='' OR r.porte=p->>'porte' OR (p->>'porte'='sem' AND r.porte IS NULL))
      AND (coalesce(p->>'aberturaDe','')='' OR r.abertura>=(p->>'aberturaDe')::date) AND (coalesce(p->>'aberturaAte','')='' OR r.abertura<=(p->>'aberturaAte')::date)
      AND (coalesce(p->>'disponibilidade','')='' OR (p->>'disponibilidade'='disponivel' AND r.situacao='a_contatar') OR (p->>'disponibilidade'='comigo' AND r.situacao IN ('cliente','atendimento','primeiro_contato','em_negociacao','proposta_enviada')) OR p->>'disponibilidade'='sem_interesse')
  ) SELECT jsonb_build_object('empresas',coalesce((SELECT jsonb_agg(to_jsonb(pagina) ORDER BY pagina.entrada DESC,pagina.id) FROM (SELECT * FROM filtradas ORDER BY entrada DESC,id LIMIT 20 OFFSET (v_pagina-1)*20) pagina),'[]'::jsonb),
    'total',(SELECT count(*) FROM filtradas),'nichos',coalesce((SELECT jsonb_agg(nicho ORDER BY nicho) FROM (SELECT DISTINCT nicho FROM vinculos WHERE coalesce(p->>'origem','')='' OR origem=p->>'origem') n),'[]'::jsonb),
    'bairros',coalesce((SELECT jsonb_agg(regiao ORDER BY regiao) FROM (SELECT DISTINCT regiao FROM escolhidos WHERE regiao<>'') b),'[]'::jsonb)) INTO v_resultado;
  RETURN v_resultado;
EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
  RAISE EXCEPTION 'filtros invalidos' USING ERRCODE='22023';
END;
$$;
REVOKE EXECUTE ON FUNCTION prospeccao_pessoal(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION prospeccao_pessoal(jsonb) TO app_usuario;
CREATE OR REPLACE FUNCTION empresa_detalhes_ler(p_empresa uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_dados jsonb;
BEGIN
  IF NOT public.pode_ler() OR NOT (public.eh_gestor() OR EXISTS (SELECT 1 FROM public.empresa_vinculo v WHERE v.empresa_id=p_empresa AND v.vendedor_id=public.usuario_atual())) THEN
    RETURN jsonb_build_object('ok',false,'motivo','sem_permissao');
  END IF;
  SELECT CASE WHEN public.eh_gestor() THEN (public.gestor_empresas_resumos_ler(ARRAY[e.id])->'empresas')->0 ELSE public.empresa_atendimento_resumo(e.id) END || jsonb_build_object(
    'razaoSocial',e.razao_social,'nomeFantasia',e.nome_fantasia,'telefone',e.telefone,'email',e.email,
    'telefonesOrigem',coalesce(d.telefones,'[]'::jsonb),'logradouro',coalesce(d.logradouro,c.logradouro),'numero',d.numero,
    'complemento',d.complemento,'cep',e.cep,'porte',d.porte,'situacaoCadastral',d.situacao,
    'dataAbertura',d.data_abertura,'dadosCadastrais',d.detalhes) INTO v_dados
  FROM public.empresa e LEFT JOIN public.empresa_dados_cadastrais d ON d.empresa_id=e.id LEFT JOIN public.cep c ON c.cep=e.cep WHERE e.id=p_empresa;
  IF v_dados IS NULL THEN RETURN jsonb_build_object('ok',false,'motivo','nao_encontrada'); END IF;
  RETURN jsonb_build_object('ok',true,'dados',v_dados);
END;
$$;
REVOKE EXECUTE ON FUNCTION empresa_detalhes_ler(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION empresa_detalhes_ler(uuid) TO app_usuario;
COMMIT;
