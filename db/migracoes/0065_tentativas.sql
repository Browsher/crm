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
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$ SELECT public.atendimento_executar(p_empresa,p_chave,p_versao,'contato',jsonb_build_object('tipo',p_tipo,'nota',nullif(btrim(p_nota),''),'proximoPasso',nullif(btrim(p_passo),''),'proximoPassoData',nullif(btrim(p_data),''),'proximoPassoHora',nullif(btrim(p_hora),''),'telefone',nullif(btrim(p_telefone),''),'canal',nullif(btrim(p_canal),''))); $$;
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
COMMIT;
