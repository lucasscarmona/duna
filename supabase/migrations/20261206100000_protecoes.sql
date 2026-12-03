-- Duna: proteções extras contra abuso (revisão de segurança).
--
-- 1. Nomes do social e de desafios sem caracteres invisíveis ou de controle
--    (ninguém fica com nome "em branco" nem embaralha o texto da tela).
-- 2. Limite de pedidos de amizade esperando resposta que uma pessoa recebe
--    (ninguém consegue inundar a lista de outra pessoa criando várias contas).
-- 3. Limite de convites de desafio esperando resposta por pessoa.
-- 4. Espaço na nuvem para contas novas: as contas criadas nos últimos 7 dias,
--    somadas, guardam até 100 MB. Se alguém criar um monte de contas para
--    encher o banco, quem já usa o Duna continua sincronizando normalmente.
-- 5. Painel com a linha das contas novas.
--
-- Pode rodar de novo sem problema.

-- ---------------------------------------------------------------------------
-- 1. Textos limpos
-- ---------------------------------------------------------------------------

-- Tira caracteres de controle e invisíveis (espaços de largura zero, marcas de
-- direção do texto, preenchimentos usados para "nome invisível"), junta espaços
-- repetidos e limita acentos empilhados. Mantém o que os emojis usam (U+200D e
-- seletores de variação).
create or replace function privado.texto_limpo(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          coalesce(p_texto, ''),
          '[\u0001-\u001F\u007F-\u009F­͏؜ᅟᅠ឴឵᠋-᠎​‌‎‏‪-‮⁠-⁯⠀ㅤ﻿ﾠ￹-￻]',
          '', 'g'),
        '([̀-ͯ]{2})[̀-ͯ]+', '\1', 'g'),
      '\s+', ' ', 'g'));
$$;

-- Tem pelo menos um caractere que aparece na tela?
create or replace function privado.texto_visivel(p_texto text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select char_length(regexp_replace(coalesce(p_texto, ''), '[\s‍︀-️̀-ͯ]', '', 'g')) > 0;
$$;

-- Nome do perfil social: limpo sempre. Nome que fica vazio: na criação dá erro;
-- numa atualização, continua o nome de antes.
create or replace function privado.social_perfis_limpar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nome := left(privado.texto_limpo(new.nome), 20);
  if not privado.texto_visivel(new.nome) then
    if tg_op = 'UPDATE' then
      new.nome := old.nome;
    else
      raise exception 'Escolha um nome com letras, números ou emojis (até 20 caracteres).' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists social_perfis_limpar on public.social_perfis;
create trigger social_perfis_limpar
  before insert or update of nome on public.social_perfis
  for each row execute function privado.social_perfis_limpar();

create or replace function privado.social_desafios_limpar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.titulo := left(privado.texto_limpo(new.titulo), 40);
  if not privado.texto_visivel(new.titulo) then
    raise exception 'O nome do desafio precisa ter de 1 a 40 caracteres.' using errcode = '22023';
  end if;
  return new;
end;
$$;

drop trigger if exists social_desafios_limpar on public.social_desafios;
create trigger social_desafios_limpar
  before insert or update of titulo on public.social_desafios
  for each row execute function privado.social_desafios_limpar();

-- Limpa o que já está salvo (nome que ficaria vazio vira "Viajante").
update public.social_perfis
  set nome = case when privado.texto_visivel(privado.texto_limpo(nome)) then privado.texto_limpo(nome) else 'Viajante' end
  where nome is distinct from privado.texto_limpo(nome) or not privado.texto_visivel(nome);
update public.social_desafios
  set titulo = case when privado.texto_visivel(privado.texto_limpo(titulo)) then privado.texto_limpo(titulo) else 'Desafio' end
  where titulo is distinct from privado.texto_limpo(titulo) or not privado.texto_visivel(titulo);

-- ---------------------------------------------------------------------------
-- 2. Pedidos de amizade recebidos: até 100 esperando resposta
-- ---------------------------------------------------------------------------

create or replace function privado.social_amizades_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  alvo uuid := case when new.pedido_por = new.a then new.b else new.a end;
begin
  if new.aceita_em is null and (
    select count(*) from public.social_amizades f
    where (f.a = alvo or f.b = alvo) and f.aceita_em is null and f.pedido_por <> alvo
  ) >= 100 then
    raise exception 'Essa pessoa tem muitos pedidos de amizade esperando resposta. Tente de novo outro dia.' using errcode = '54000';
  end if;
  return new;
end;
$$;

drop trigger if exists social_amizades_limite on public.social_amizades;
create trigger social_amizades_limite
  before insert on public.social_amizades
  for each row execute function privado.social_amizades_limite();

-- ---------------------------------------------------------------------------
-- 3. Convites de desafio: até 20 esperando resposta por pessoa
-- ---------------------------------------------------------------------------

-- Passou do limite, o convite simplesmente não é criado (quem convidou vê a
-- pessoa como não convidada).
create or replace function privado.social_convites_limite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.aceito and (
    select count(*) from public.social_desafio_membros m where m.user_id = new.user_id and not m.aceito
  ) >= 20 then
    return null;
  end if;
  return new;
end;
$$;

drop trigger if exists social_convites_limite on public.social_desafio_membros;
create trigger social_convites_limite
  before insert on public.social_desafio_membros
  for each row execute function privado.social_convites_limite();

-- ---------------------------------------------------------------------------
-- 4. Espaço para contas novas
-- ---------------------------------------------------------------------------

-- Igual à versão anterior (cota de 30 MB por conta e banco até 450 MB), mais o
-- limite das contas novas.
create or replace function public.enviar_registros(lote jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  limite constant bigint := 30 * 1024 * 1024;
  limite_banco constant bigint := 450 * 1024 * 1024;
  limite_novas constant bigint := 100 * 1024 * 1024;
  aumento bigint;
  usado bigint;
  gravados integer;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if jsonb_typeof(lote) <> 'array' or jsonb_array_length(lote) > 1000 then
    raise exception 'Lote inválido.' using errcode = '22023';
  end if;

  -- Quanto a conta vai crescer com o que de fato será gravado.
  select coalesce(sum(octet_length(e.dados::text)::bigint - coalesce(octet_length(atual.dados::text), 0)), 0)
    into aumento
  from jsonb_to_recordset(lote) as e(colecao text, id text, dados jsonb, atualizado_em timestamptz, excluido_em timestamptz)
  left join public.registros atual on atual.user_id = quem and atual.colecao = e.colecao and atual.id = e.id
  where atual.user_id is null or atual.atualizado_em <= e.atualizado_em;

  if aumento > 0 then
    -- Trava a linha de uso da conta: dois aparelhos enviando juntos não passam da cota.
    select u.bytes into usado from privado.registros_uso u where u.user_id = quem for update;
    if coalesce(usado, 0) + aumento > limite then
      raise exception 'Sua conta chegou ao limite de espaço na nuvem (30 MB). Para liberar espaço, apague notas antigas e esvazie a lixeira das notas.'
        using errcode = '53400', hint = 'cota';
    end if;
    if pg_database_size(current_database()) > limite_banco then
      raise exception 'A nuvem do Duna está sem espaço no momento. Seus dados continuam salvos neste aparelho.'
        using errcode = '53100', hint = 'banco_cheio';
    end if;
    if exists (select 1 from auth.users a where a.id = quem and a.created_at > now() - interval '7 days')
       and (select coalesce(sum(u.bytes), 0) from privado.registros_uso u
            join auth.users a on a.id = u.user_id
            where a.created_at > now() - interval '7 days') + aumento > limite_novas then
      raise exception 'A nuvem do Duna está recebendo muitas contas novas agora. Seus dados continuam salvos neste aparelho e vão para a nuvem nos próximos dias.'
        using errcode = '53100', hint = 'banco_cheio';
    end if;
  end if;

  insert into public.registros (user_id, colecao, id, dados, atualizado_em, excluido_em)
  select quem, r.colecao, r.id, r.dados, r.atualizado_em, r.excluido_em
  from jsonb_to_recordset(lote) as r(colecao text, id text, dados jsonb, atualizado_em timestamptz, excluido_em timestamptz)
  on conflict (user_id, colecao, id) do update
    set dados = excluded.dados,
        atualizado_em = excluded.atualizado_em,
        excluido_em = excluded.excluido_em
    where public.registros.atualizado_em <= excluded.atualizado_em;

  get diagnostics gravados = row_count;
  return gravados;
end;
$$;

revoke all on function public.enviar_registros(jsonb) from public, anon;
grant execute on function public.enviar_registros(jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Painel (com as contas novas)
-- ---------------------------------------------------------------------------

create or replace function privado.painel()
returns table (item text, valor text)
language sql
stable
security definer
set search_path = ''
as $$
  select 'Tamanho do banco', pg_size_pretty(pg_database_size(current_database())) || ' (plano grátis: 500 MB; o Duna para de aceitar dados novos em 450 MB)'
  union all select 'Contas', (select count(*)::text from auth.users)
  union all select 'Contas criadas nos últimos 7 dias',
    (select count(*)::text from auth.users where created_at > now() - interval '7 days')
  union all select 'Espaço das contas novas (7 dias)',
    (select pg_size_pretty(coalesce(sum(u.bytes), 0)) from privado.registros_uso u
     join auth.users a on a.id = u.user_id where a.created_at > now() - interval '7 days') || ' (limite: 100 MB)'
  union all select 'Contas com dados na nuvem', (select count(*)::text from privado.registros_uso where linhas > 0)
  union all select 'Itens na nuvem (todas as contas)', (select coalesce(sum(linhas), 0)::text from privado.registros_uso)
  union all select 'Espaço dos itens (todas as contas)', (select pg_size_pretty(coalesce(sum(bytes), 0)) from privado.registros_uso)
  union all select 'Maior conta', (select coalesce(pg_size_pretty(max(bytes)), '0 bytes') || ' (cota: 30 MB)' from privado.registros_uso)
  union all select 'Contas acima de 80% da cota', (select count(*)::text from privado.registros_uso where bytes > 0.8 * 30 * 1024 * 1024)
  union all select 'Aparelhos com lembretes', (select count(*)::text from public.push_inscricoes)
  union all select 'Lembretes na fila', (select count(*)::text from public.lembretes where enviado_em is null)
  union all select 'Pessoas no social', (select count(*)::text from public.social_perfis)
  union all select 'Histórico do agendador (linhas)', (select count(*)::text from cron.job_run_details)
  union all select 'Falhas do agendador (últimas 24 h)',
    (select count(*)::text from cron.job_run_details where status = 'failed' and start_time > now() - interval '1 day')
  union all select 'Erros do app (últimos 7 dias)',
    (select coalesce(sum(vezes), 0)::text || ' vezes, ' || count(*)::text || ' tipos' from privado.erros where ultimo_em > now() - interval '7 days')
  union all select 'Última faxina',
    coalesce((select to_char(max(start_time) at time zone 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI')
              from cron.job_run_details where command like '%privado.faxina%'), 'ainda não rodou');
$$;

-- Nada do schema privado fica acessível pela API.
revoke all on all functions in schema privado from public, anon, authenticated;
