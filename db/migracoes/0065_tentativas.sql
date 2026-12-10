-- ver docs/db/0065.md
BEGIN;
ALTER TABLE contato
  ADD COLUMN telefone text CHECK (telefone ~ '^[0-9]{10,11}$'),
  ADD COLUMN canal text CHECK (canal IN ('ligacao','whatsapp')),
  ADD COLUMN proximo_passo_hora time,
  ADD CONSTRAINT contato_hora_com_data CHECK (proximo_passo_hora IS NULL OR proximo_passo_data IS NOT NULL);
CREATE OR REPLACE FUNCTION atendimento_executar(p_empresa uuid,p_chave uuid,p_versao integer,p_operacao text,p_entrada jsonb) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_eu uuid := public.usuario_atual();
  v_v public.empresa_vinculo;
  v_op public.empresa_atendimento_operacao;
  v_entrada jsonb := p_entrada || jsonb_build_object('versao',p_versao);
  v_resultado jsonb;
  v_tipo text := p_entrada->>'tipo';
  v_nota text := p_entrada->>'nota';
  v_passo text := p_entrada->>'proximoPasso';
  v_data_texto text := p_entrada->>'proximoPassoData';
  v_data date;
  v_hora_texto text := p_entrada->>'proximoPassoHora';
  v_hora time;
  v_telefone text := p_entrada->>'telefone';
  v_canal text := p_entrada->>'canal';
  v_contato uuid;
  v_negociacao uuid;
BEGIN
  IF NOT public.pode_escrever() OR NOT EXISTS (SELECT 1 FROM public.usuario WHERE id=v_eu AND ativo AND papel='vendedor') THEN
    RETURN jsonb_build_object('ok',false,'motivo','sem_permissao'); END IF;
  IF p_empresa IS NULL OR p_chave IS NULL OR p_versao IS NULL OR p_versao<1 THEN RETURN jsonb_build_object('ok',false,'motivo','dados_invalidos'); END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock_shared(27,1);
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_eu::text,25));
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_chave::text,52));
  PERFORM 1 FROM public.usuario WHERE id=v_eu FOR SHARE;
  PERFORM 1 FROM public.empresa WHERE id=p_empresa FOR UPDATE;
  IF NOT public.pode_escrever() OR NOT EXISTS (SELECT 1 FROM public.usuario WHERE id=v_eu AND ativo AND papel='vendedor') THEN
    RETURN jsonb_build_object('ok',false,'motivo','sem_permissao'); END IF;
  SELECT * INTO v_v FROM public.empresa_vinculo WHERE empresa_id=p_empresa FOR UPDATE;
  IF v_v.vendedor_id IS DISTINCT FROM v_eu THEN RETURN jsonb_build_object('ok',false,'motivo','sem_permissao'); END IF;
  SELECT * INTO v_op FROM public.empresa_atendimento_operacao WHERE chave=p_chave;
  IF FOUND THEN
    IF v_op.usuario_id=v_eu AND v_op.empresa_id=p_empresa AND v_op.operacao=p_operacao AND v_op.entrada=v_entrada THEN
      RETURN CASE WHEN v_op.resultado->>'ok'='true' THEN v_op.resultado || jsonb_build_object('repetida',true) ELSE v_op.resultado END;
    END IF;
    RETURN jsonb_build_object('ok',false,'motivo','chave_reutilizada');
  END IF;
  <<aplicar>>
  BEGIN
    IF public.empresa_atendimento_motivo(p_empresa) IS NOT NULL THEN v_resultado:=jsonb_build_object('ok',false,'motivo','desatualizada'); EXIT aplicar; END IF;
    IF v_v.versao<>p_versao THEN v_resultado:=jsonb_build_object('ok',false,'motivo','desatualizada'); EXIT aplicar; END IF;
    IF p_operacao NOT IN ('retomar','devolver_funil') AND v_v.arquivada_em IS NOT NULL THEN v_resultado:=jsonb_build_object('ok',false,'motivo','arquivada'); EXIT aplicar; END IF;
    IF p_operacao='contato' THEN
      IF v_tipo IS NULL OR v_tipo NOT IN ('nao_liguei','nao_atendeu','mensagem_enviada','retornar_depois','sem_interesse','interessado','acompanhamento')
        OR (v_passo IS NULL)<>(v_data_texto IS NULL) OR length(v_nota)>2000 OR length(v_passo)>2000
        OR (v_tipo='sem_interesse' AND v_passo IS NOT NULL)
        OR (v_tipo IN ('retornar_depois','acompanhamento') AND v_passo IS NULL)
        OR (v_tipo='acompanhamento' AND NOT public.empresa_cliente(p_empresa) AND NOT EXISTS (SELECT 1 FROM public.negociacao WHERE empresa_id=p_empresa AND encerrada_em IS NULL)) THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar; END IF;
      IF v_data_texto IS NOT NULL THEN
        IF v_data_texto !~ '^\d{4}-\d{2}-\d{2}$' THEN v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar; END IF;
        BEGIN v_data:=v_data_texto::date;
        EXCEPTION WHEN datetime_field_overflow OR invalid_datetime_format THEN
          v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar;
        END;
        IF NOT isfinite(v_data) OR v_data<'0001-01-01'::date THEN v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar; END IF;
      END IF;
      IF (v_hora_texto IS NOT NULL AND (v_data IS NULL OR v_hora_texto !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
        OR (v_telefone IS NOT NULL AND v_telefone !~ '^[0-9]{10,11}$')
        OR (v_canal IS NOT NULL AND v_canal NOT IN ('ligacao','whatsapp'))
        OR (v_tipo='mensagem_enviada' AND v_canal='ligacao') THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar; END IF;
      v_hora:=v_hora_texto::time;
      IF v_tipo='mensagem_enviada' THEN v_canal:='whatsapp'; END IF;
      IF EXISTS (SELECT 1 FROM public.empresa_fila WHERE empresa_id=p_empresa AND vendedor_id IS NOT NULL AND vendedor_id<>v_eu)
        OR EXISTS (SELECT 1 FROM public.negociacao WHERE empresa_id=p_empresa AND encerrada_em IS NULL AND vendedor_id<>v_eu) THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','sem_permissao'); EXIT aplicar; END IF;
      INSERT INTO public.contato(empresa_id,tipo,nota,proximo_passo,proximo_passo_data,proximo_passo_hora,telefone,canal) VALUES(p_empresa,v_tipo,v_nota,v_passo,v_data,v_hora,v_telefone,v_canal) RETURNING id INTO v_contato;
      UPDATE public.empresa_vinculo SET iniciada_em=coalesce(iniciada_em,clock_timestamp()),agenda_contato_id=CASE WHEN v_data IS NOT NULL THEN v_contato ELSE agenda_contato_id END WHERE empresa_id=p_empresa;
      IF v_tipo='sem_interesse' THEN PERFORM public.atendimento_arquivar_interno(p_empresa);
      ELSIF v_tipo IN ('interessado','retornar_depois') AND NOT public.empresa_cliente(p_empresa) THEN
        INSERT INTO public.empresa_fila(empresa_id,vendedor_id) VALUES(p_empresa,v_eu) ON CONFLICT(empresa_id) DO UPDATE SET vendedor_id=v_eu,reservado_por=NULL,reservado_ate=NULL;
        IF NOT EXISTS (SELECT 1 FROM public.negociacao WHERE empresa_id=p_empresa AND encerrada_em IS NULL) THEN
          INSERT INTO public.negociacao(empresa_id,vendedor_id) VALUES(p_empresa,v_eu);
        END IF;
      END IF;
    ELSIF p_operacao='arquivar' THEN
      v_negociacao:=(p_entrada->>'negociacaoId')::uuid;
      IF v_negociacao IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.negociacao WHERE id=v_negociacao AND empresa_id=p_empresa AND vendedor_id=v_eu AND encerrada_em IS NULL) THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','desatualizada'); EXIT aplicar; END IF;
      IF EXISTS (SELECT 1 FROM public.empresa_fila WHERE empresa_id=p_empresa AND vendedor_id IS NOT NULL AND vendedor_id<>v_eu)
        OR EXISTS (SELECT 1 FROM public.negociacao WHERE empresa_id=p_empresa AND encerrada_em IS NULL AND vendedor_id<>v_eu) THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','sem_permissao'); EXIT aplicar; END IF;
      PERFORM public.atendimento_arquivar_interno(p_empresa);
    ELSIF p_operacao='devolver_funil' THEN
      v_negociacao:=(p_entrada->>'negociacaoId')::uuid;
      IF v_negociacao IS NULL THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar; END IF;
      IF public.funil_arquivo_negociacao(v_v) IS DISTINCT FROM v_negociacao THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','desatualizada'); EXIT aplicar; END IF;
      INSERT INTO public.empresa_fila AS f(empresa_id,vendedor_id) VALUES(p_empresa,v_eu)
        ON CONFLICT(empresa_id) DO UPDATE SET vendedor_id=v_eu,reservado_por=NULL,reservado_ate=NULL WHERE f.vendedor_id IS NULL;
      IF NOT FOUND AND NOT EXISTS(SELECT 1 FROM public.empresa_fila WHERE empresa_id=p_empresa AND vendedor_id=v_eu) THEN
        v_resultado:=jsonb_build_object('ok',false,'motivo','desatualizada'); EXIT aplicar; END IF;
      UPDATE public.empresa_vinculo SET arquivada_em=NULL WHERE empresa_id=p_empresa;
      INSERT INTO public.negociacao(empresa_id,vendedor_id) VALUES(p_empresa,v_eu);
    ELSIF p_operacao='retomar' THEN
      UPDATE public.empresa_vinculo SET arquivada_em=NULL WHERE empresa_id=p_empresa;
    ELSIF p_operacao='iniciar' THEN
      UPDATE public.empresa_vinculo SET iniciada_em=coalesce(iniciada_em,clock_timestamp()) WHERE empresa_id=p_empresa;
    ELSE v_resultado:=jsonb_build_object('ok',false,'motivo','dados_invalidos'); EXIT aplicar;
    END IF;
    UPDATE public.empresa_vinculo SET versao=versao+1 WHERE empresa_id=p_empresa RETURNING versao INTO v_v.versao;
    v_resultado:=jsonb_build_object('ok',true,'versao',v_v.versao,'repetida',false);
  END;
  INSERT INTO public.empresa_atendimento_operacao(chave,usuario_id,empresa_id,operacao,entrada,resultado) VALUES(p_chave,v_eu,p_empresa,p_operacao,v_entrada,v_resultado);
  RETURN v_resultado;
END;
$$;
CREATE FUNCTION contato_registrar_direto(p_empresa uuid,p_chave uuid,p_versao integer,p_tipo text,p_nota text,p_passo text,p_data text,p_hora text,p_telefone text,p_canal text) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.atendimento_executar(p_empresa,p_chave,p_versao,'contato',jsonb_build_object('tipo',p_tipo,'nota',nullif(btrim(p_nota),''),'proximoPasso',nullif(btrim(p_passo),''),'proximoPassoData',nullif(btrim(p_data),''))
  || jsonb_strip_nulls(jsonb_build_object('proximoPassoHora',nullif(btrim(p_hora),''),'telefone',nullif(btrim(p_telefone),''),'canal',nullif(btrim(p_canal),'')))); $$;
REVOKE EXECUTE ON FUNCTION contato_registrar_direto(uuid,uuid,integer,text,text,text,text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION contato_registrar_direto(uuid,uuid,integer,text,text,text,text,text,text,text) TO app_usuario;
CREATE TABLE telefone_marcacao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES empresa(id) ON DELETE RESTRICT,
  telefone text NOT NULL CHECK (telefone ~ '^[0-9]{10,11}$'),
  acao text NOT NULL CHECK (acao IN ('marcou','desfez')),
  motivo text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  criado_por uuid REFERENCES usuario(id),
  CHECK ((acao='marcou') = (motivo IS NOT NULL) AND (motivo IS NULL OR motivo IN ('nao_existe','outra_empresa')))
);
CREATE INDEX telefone_marcacao_empresa_idx ON telefone_marcacao (empresa_id, telefone, criado_em DESC, id DESC);
ALTER TABLE telefone_marcacao ENABLE ROW LEVEL SECURITY;
CREATE POLICY telefone_marcacao_leitura ON telefone_marcacao FOR SELECT
  USING (public.pode_ler() AND EXISTS (SELECT 1 FROM public.empresa e WHERE e.id=telefone_marcacao.empresa_id));
GRANT SELECT ON telefone_marcacao TO app_usuario;
CREATE FUNCTION telefone_marcacao_aplicar(p_empresa uuid,p_telefone text,p_acao text,p_motivo text) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_eu uuid := public.usuario_atual();
  v_vendedor uuid;
  v_vinculado boolean;
  v_atual record;
BEGIN
  PERFORM 1 FROM public.empresa WHERE id=p_empresa FOR UPDATE;
  IF NOT FOUND OR NOT public.pode_escrever() THEN RETURN jsonb_build_object('ok',false,'motivo','sem_permissao'); END IF;
  SELECT v.vendedor_id,true INTO v_vendedor,v_vinculado FROM public.empresa_vinculo v WHERE v.empresa_id=p_empresa;
  IF NOT public.eh_gestor() AND NOT (coalesce(v_vinculado,false) AND v_vendedor=v_eu
    AND EXISTS (SELECT 1 FROM public.usuario u WHERE u.id=v_eu AND u.ativo AND u.papel='vendedor')) THEN
    RETURN jsonb_build_object('ok',false,'motivo','sem_permissao');
  END IF;
  IF p_telefone IS NULL OR NOT public.empresa_telefones_lista(p_empresa,v_vendedor) ? p_telefone
    OR (p_acao='marcou' AND (p_motivo IS NULL OR p_motivo NOT IN ('nao_existe','outra_empresa'))) THEN
    RETURN jsonb_build_object('ok',false,'motivo','dados_invalidos');
  END IF;
  SELECT m.acao,m.motivo INTO v_atual FROM public.telefone_marcacao m
  WHERE m.empresa_id=p_empresa AND m.telefone=p_telefone ORDER BY m.criado_em DESC,m.id DESC LIMIT 1;
  IF (p_acao='desfez' AND coalesce(v_atual.acao,'desfez')='desfez')
    OR (p_acao='marcou' AND v_atual.acao='marcou' AND v_atual.motivo=p_motivo) THEN
    RETURN jsonb_build_object('ok',true,'alterada',false);
  END IF;
  INSERT INTO public.telefone_marcacao(empresa_id,telefone,acao,motivo,criado_em,criado_por)
  VALUES(p_empresa,p_telefone,p_acao,CASE WHEN p_acao='marcou' THEN p_motivo END,clock_timestamp(),v_eu);
  RETURN jsonb_build_object('ok',true,'alterada',true);
END;
$$;
REVOKE EXECUTE ON FUNCTION telefone_marcacao_aplicar(uuid,text,text,text) FROM PUBLIC;
CREATE FUNCTION telefone_marcar(p_empresa uuid,p_telefone text,p_motivo text) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.telefone_marcacao_aplicar(p_empresa,p_telefone,'marcou',p_motivo); $$;
CREATE FUNCTION telefone_desmarcar(p_empresa uuid,p_telefone text) RETURNS jsonb
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.telefone_marcacao_aplicar(p_empresa,p_telefone,'desfez',NULL); $$;
REVOKE EXECUTE ON FUNCTION telefone_marcar(uuid,text,text),telefone_desmarcar(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION telefone_marcar(uuid,text,text),telefone_desmarcar(uuid,text) TO app_usuario;
CREATE FUNCTION empresa_telefones_situacao(p_empresa uuid,p_vendedor uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
  WITH lista AS MATERIALIZED (
    SELECT t.numero,t.ordem FROM jsonb_array_elements_text(public.empresa_telefones_lista(p_empresa,p_vendedor)) WITH ORDINALITY t(numero,ordem)
  ), estado AS (
    SELECT DISTINCT ON (m.telefone) m.telefone,m.acao,m.motivo,m.criado_em,m.criado_por FROM public.telefone_marcacao m
    WHERE m.empresa_id=p_empresa ORDER BY m.telefone,m.criado_em DESC,m.id DESC
  ), riscados AS MATERIALIZED (
    SELECT l.numero,l.ordem,s.motivo,s.criado_em,u.nome FROM lista l JOIN estado s ON s.telefone=l.numero AND s.acao='marcou'
    LEFT JOIN public.usuario_publico u ON u.id=s.criado_por
  ), tentativas AS MATERIALIZED (
    SELECT c.id,c.telefone,c.tipo,c.criado_em,c.tipo IN ('retornar_depois','sem_interesse','interessado','acompanhamento') conversa
    FROM public.contato c JOIN lista l ON l.numero=c.telefone WHERE c.empresa_id=p_empresa AND c.tipo<>'nao_liguei'
  ), ultima_conversa AS (
    SELECT telefone,max(criado_em) em FROM tentativas WHERE conversa GROUP BY telefone
  ), por_numero AS (
    SELECT t.telefone,
      count(*) FILTER (WHERE NOT t.conversa AND (u.em IS NULL OR t.criado_em>u.em)) sem_resposta,
      max(t.criado_em) FILTER (WHERE NOT t.conversa AND (u.em IS NULL OR t.criado_em>u.em)) ultima,
      (array_agg(t.conversa ORDER BY t.criado_em DESC,t.id DESC))[1] recente_conversa,u.em falou
    FROM tentativas t LEFT JOIN ultima_conversa u ON u.telefone=t.telefone GROUP BY t.telefone,u.em
  )
  SELECT jsonb_build_object(
    'telefones',coalesce((SELECT jsonb_agg(l.numero ORDER BY l.ordem) FROM lista l WHERE NOT EXISTS (SELECT 1 FROM riscados r WHERE r.numero=l.numero)),'[]'::jsonb),
    'telefonesRiscados',coalesce((SELECT jsonb_agg(jsonb_build_object('numero',r.numero,'motivo',r.motivo,'por',r.nome,'em',r.criado_em) ORDER BY r.ordem) FROM riscados r),'[]'::jsonb),
    'telefonesTentativas',coalesce((SELECT jsonb_object_agg(p.telefone,jsonb_build_object('semResposta',p.sem_resposta,
      'ultimaEm',(p.ultima AT TIME ZONE 'America/Sao_Paulo')::date,
      'falouEm',CASE WHEN p.recente_conversa THEN (p.falou AT TIME ZONE 'America/Sao_Paulo')::date END)) FROM por_numero p),'{}'::jsonb),
    'whatsappConfirmado',(SELECT w.numero FROM (SELECT public.empresa_whatsapp_confirmado(p_empresa,p_vendedor) numero) w
      WHERE NOT EXISTS (SELECT 1 FROM riscados r WHERE r.numero=w.numero)));
$$;
REVOKE EXECUTE ON FUNCTION empresa_telefones_situacao(uuid,uuid) FROM PUBLIC;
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
    'motivoIndisponibilidade',estado.motivo)
  || CASE WHEN public.eh_gestor() OR v.vendedor_id=public.usuario_atual() THEN
      public.empresa_telefones_situacao(e.id,v.vendedor_id) || jsonb_build_object('contatoNome',e.contato_nome,
        'tentativas',(SELECT count(*) FROM public.contato ct WHERE ct.empresa_id=e.id AND ct.tipo<>'nao_liguei'),
        'retornoCombinado',(SELECT jsonb_build_object('data',a.proximo_passo_data,'hora',to_char(a.proximo_passo_hora,'HH24:MI'))
          FROM public.contato a WHERE a.id=v.agenda_contato_id AND v.arquivada_em IS NULL AND a.proximo_passo_data IS NOT NULL))
    ELSE '{"telefones":[],"telefonesRiscados":[],"telefonesTentativas":{},"whatsappConfirmado":null,"contatoNome":null,"tentativas":null,"retornoCombinado":null}'::jsonb END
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
      s.dados->'telefones' telefones,s.dados->>'contatoNome' AS "contatoNome",s.dados->>'whatsappConfirmado' AS "whatsappConfirmado",
      (s.dados->>'tentativas')::integer tentativas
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
CREATE FUNCTION dia_util_somar(p_data date,p_dias integer) RETURNS date
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT d::date FROM generate_series(p_data+1,p_data+p_dias*2+7,interval '1 day') d
  WHERE extract(isodow FROM d)<6 ORDER BY d OFFSET greatest(p_dias,1)-1 LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION dia_util_somar(date,integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dia_util_somar(date,integer) TO app_usuario;
CREATE FUNCTION atendimento_tentar_de_novo(p_empresa uuid) RETURNS TABLE(data date,tipo text,em timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT public.dia_util_somar((u.criado_em AT TIME ZONE 'America/Sao_Paulo')::date,CASE u.tipo WHEN 'nao_atendeu' THEN 2 ELSE 1 END),u.tipo,u.criado_em
  FROM public.empresa_vinculo v
  CROSS JOIN LATERAL (SELECT c.tipo,c.criado_em FROM public.contato c WHERE c.empresa_id=v.empresa_id AND c.tipo<>'nao_liguei'
    ORDER BY c.criado_em DESC,c.id DESC LIMIT 1) u
  WHERE v.empresa_id=p_empresa AND public.pode_ler() AND (v.vendedor_id=public.usuario_atual() OR public.eh_gestor())
    AND v.arquivada_em IS NULL AND v.agenda_contato_id IS NULL AND u.tipo IN ('nao_atendeu','mensagem_enviada')
    AND NOT public.empresa_cliente(p_empresa);
$$;
REVOKE EXECUTE ON FUNCTION atendimento_tentar_de_novo(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION atendimento_tentar_de_novo(uuid) TO app_usuario;
COMMIT;
