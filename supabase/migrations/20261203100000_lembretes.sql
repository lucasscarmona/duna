-- Duna: lembretes no celular e no computador (Web Push).
--
-- Como funciona:
-- 1. Cada aparelho que liga os lembretes guarda aqui a sua inscrição de push:
--    o endereço do serviço de push do navegador (Google, Apple, Mozilla…) e as
--    chaves públicas daquele aparelho.
-- 2. O app calcula os lembretes dos próximos dias (antes de cada tarefa, resumo
--    da manhã, sequência em risco) e envia a lista. Cada envio substitui o que
--    ainda não saiu.
-- 3. A cada minuto o pg_cron confere se tem lembrete na hora. Se tiver, chama a
--    função enviar-lembretes, que criptografa a mensagem para cada aparelho e
--    entrega ao serviço de push.
--
-- As chaves VAPID (que identificam o Duna para os serviços de push) são criadas
-- pela própria função na primeira vez que ela roda e ficam no schema `privado`,
-- que a API não expõe. Ninguém precisa copiar chave secreta.
--
-- Pode rodar de novo sem problema: nada é apagado e nenhuma chave muda.

-- Extensões: pg_cron (agenda dentro do banco) e pg_net (chamadas HTTP).
do $$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    begin
      create extension pg_cron with schema pg_catalog;
    exception when others then
      create extension pg_cron;
    end;
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net')
     and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    begin
      create extension pg_net with schema extensions;
    exception when others then
      create extension pg_net;
    end;
  end if;
end;
$$;

-- Configuração interna: endereço da função, senha do agendador e chaves VAPID.
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table if not exists privado.config (
  chave text primary key,
  valor text not null,
  atualizado_em timestamptz not null default now()
);
alter table privado.config enable row level security;
revoke all on table privado.config from public, anon, authenticated;

insert into privado.config (chave, valor) values
  ('url_funcao', 'https://hccbndvaesmoygqzzqfc.supabase.co/functions/v1/enviar-lembretes'),
  -- Senha que o agendador manda para a função (ela só aceita pedidos com ela).
  ('token_lembretes', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (chave) do nothing;

-- Inscrições de push (uma por aparelho/navegador).
create table if not exists public.push_inscricoes (
  endpoint text primary key check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$'),
  auth text not null check (auth ~ '^[A-Za-z0-9_-]{16,30}$'),
  aparelho text not null default '' check (char_length(aparelho) <= 80),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.push_inscricoes is 'Aparelhos que recebem lembretes do Duna. Acesso só pelas funções abaixo.';

create index if not exists push_inscricoes_user_idx on public.push_inscricoes (user_id);
alter table public.push_inscricoes enable row level security;
revoke all on table public.push_inscricoes from public, anon, authenticated;

-- Lembretes que ainda vão sair (e os que saíram nos últimos 2 dias).
create table if not exists public.lembretes (
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Identificador estável (ex.: tarefa:{série}:{dia}:{início}): evita mandar duas vezes.
  chave text not null check (char_length(chave) between 1 and 120),
  enviar_em timestamptz not null,
  titulo text not null check (char_length(titulo) between 1 and 120),
  corpo text not null default '' check (char_length(corpo) <= 300),
  -- Tela do app que abre ao tocar (ex.: #/agenda).
  url text not null default '' check (char_length(url) <= 200),
  -- Por quanto tempo (segundos) o serviço de push tenta entregar.
  validade integer not null default 900 check (validade between 60 and 86400),
  enviado_em timestamptz,
  primary key (user_id, chave)
);

comment on table public.lembretes is 'Lembretes calculados pelo app. Acesso só pelas funções abaixo.';

create index if not exists lembretes_enviar_em_idx on public.lembretes (enviar_em);
alter table public.lembretes enable row level security;
revoke all on table public.lembretes from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------

create or replace function privado.conferir_token(p_token text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_token is null or not exists (
    select 1 from privado.config where chave = 'token_lembretes' and valor = p_token
  ) then
    raise exception 'Token inválido.' using errcode = '28000';
  end if;
end;
$$;

-- Roda a cada minuto. Só chama a função quando há lembrete na hora (ou quando
-- as chaves VAPID ainda não existem, para ela criá-las).
create or replace function privado.disparar_lembretes()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pedido bigint;
  destino text;
  senha text;
begin
  delete from public.lembretes where enviar_em < now() - interval '2 days';

  if exists (select 1 from privado.config where chave = 'vapid')
     and not exists (select 1 from public.lembretes where enviado_em is null and enviar_em <= now()) then
    return;
  end if;

  select valor into destino from privado.config where chave = 'url_funcao';
  select valor into senha from privado.config where chave = 'token_lembretes';

  select net.http_post(
    url := destino,
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-duna-token', senha),
    timeout_milliseconds := 15000
  ) into pedido;

  insert into privado.config (chave, valor) values ('ultimo_pedido', pedido::text)
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();
end;
$$;

revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Para o app (pessoa logada)
-- ---------------------------------------------------------------------------

-- Chave pública VAPID (o navegador precisa dela para criar a inscrição).
create or replace function public.chave_publica_push()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select (valor::jsonb) ->> 'publica' from privado.config where chave = 'vapid';
$$;

-- Liga este aparelho à conta. Se o aparelho era de outra conta, passa para esta.
-- Devolve quantos aparelhos da conta recebem lembretes.
create or replace function public.registrar_push(p_endpoint text, p_p256dh text, p_auth text, p_aparelho text default '')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  total integer;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;

  insert into public.push_inscricoes (endpoint, user_id, p256dh, auth, aparelho)
  values (p_endpoint, quem, p_p256dh, p_auth, left(coalesce(p_aparelho, ''), 80))
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        aparelho = excluded.aparelho,
        atualizado_em = now();

  -- No máximo 10 aparelhos por conta (os mais antigos saem).
  delete from public.push_inscricoes
  where endpoint in (
    select endpoint from public.push_inscricoes
    where user_id = quem
    order by atualizado_em desc
    offset 10
  );

  select count(*) into total from public.push_inscricoes where user_id = quem;
  return total;
end;
$$;

-- Desliga este aparelho. Devolve quantos aparelhos da conta continuam ligados.
create or replace function public.remover_push(p_endpoint text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  total integer;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  delete from public.push_inscricoes where endpoint = p_endpoint and user_id = quem;
  select count(*) into total from public.push_inscricoes where user_id = quem;
  if total = 0 then
    delete from public.lembretes where user_id = quem and enviado_em is null;
  end if;
  return total;
end;
$$;

-- Substitui os lembretes que ainda não saíram pela lista nova.
-- Itens: [{chave, enviar_em, titulo, corpo, url, validade}]. Devolve quantos
-- aparelhos recebem (0 = nenhum, e então nada é guardado).
create or replace function public.agendar_lembretes(p_itens jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  aparelhos integer;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) > 300 then
    raise exception 'Lista de lembretes inválida.' using errcode = '22023';
  end if;

  select count(*) into aparelhos from public.push_inscricoes where user_id = quem;
  if aparelhos = 0 then
    delete from public.lembretes where user_id = quem and enviado_em is null;
    return 0;
  end if;

  delete from public.lembretes l
  where l.user_id = quem
    and l.enviado_em is null
    and not exists (select 1 from jsonb_array_elements(p_itens) e where e ->> 'chave' = l.chave);

  insert into public.lembretes (user_id, chave, enviar_em, titulo, corpo, url, validade)
  select distinct on (r.chave)
    quem,
    r.chave,
    r.enviar_em,
    left(r.titulo, 120),
    left(coalesce(r.corpo, ''), 300),
    left(coalesce(r.url, ''), 200),
    least(greatest(coalesce(r.validade, 900), 60), 86400)
  from jsonb_to_recordset(p_itens) as r(chave text, enviar_em timestamptz, titulo text, corpo text, url text, validade integer)
  where char_length(coalesce(r.chave, '')) between 1 and 120
    and coalesce(r.titulo, '') <> ''
    and r.enviar_em > now()
    and r.enviar_em < now() + interval '15 days'
  order by r.chave, r.enviar_em
  on conflict (user_id, chave) do update
    set enviar_em = excluded.enviar_em,
        titulo = excluded.titulo,
        corpo = excluded.corpo,
        url = excluded.url,
        validade = excluded.validade
    where public.lembretes.enviado_em is null;

  return aparelhos;
end;
$$;

-- Manda um lembrete de teste agora para todos os aparelhos da conta.
create or replace function public.lembrete_teste()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  aparelhos integer;
  pronto boolean := exists (select 1 from privado.config where chave = 'vapid');
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;

  select count(*) into aparelhos from public.push_inscricoes where user_id = quem;
  if aparelhos = 0 or not pronto then
    return jsonb_build_object('aparelhos', aparelhos, 'pronto', pronto);
  end if;

  if (select count(*) from public.lembretes
      where user_id = quem and chave like 'teste:%' and enviar_em > now() - interval '10 minutes') >= 5 then
    raise exception 'Muitos testes seguidos. Espere uns minutos.' using errcode = '54000';
  end if;

  insert into public.lembretes (user_id, chave, enviar_em, titulo, corpo, url, validade)
  values (
    quem,
    'teste:' || replace(gen_random_uuid()::text, '-', ''),
    now(),
    'Lembretes ligados!',
    'É assim que o Duna vai te avisar das tarefas.',
    '#/',
    600
  );

  perform privado.disparar_lembretes();
  return jsonb_build_object('aparelhos', aparelhos, 'pronto', pronto);
end;
$$;

-- Situação do envio (para a tela de Configurações ajudar quando algo falha).
create or replace function public.lembretes_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  aparelhos integer;
  pedido bigint;
  resposta jsonb;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  select count(*) into aparelhos from public.push_inscricoes where user_id = quem;
  select valor::bigint into pedido from privado.config where chave = 'ultimo_pedido';
  if pedido is not null then
    begin
      execute 'select jsonb_build_object(''status'', status_code, ''erro'', error_msg, ''em'', created)
               from net._http_response where id = $1'
        into resposta using pedido;
    exception when others then
      resposta := null;
    end;
  end if;
  return jsonb_build_object(
    'pronto', exists (select 1 from privado.config where chave = 'vapid'),
    'aparelhos', aparelhos,
    'ultima_execucao', (select atualizado_em from privado.config where chave = 'ultima_execucao'),
    'ultima_resposta', resposta
  );
end;
$$;

revoke all on function public.chave_publica_push() from public, anon;
revoke all on function public.registrar_push(text, text, text, text) from public, anon;
revoke all on function public.remover_push(text) from public, anon;
revoke all on function public.agendar_lembretes(jsonb) from public, anon;
revoke all on function public.lembrete_teste() from public, anon;
revoke all on function public.lembretes_status() from public, anon;
grant execute on function public.chave_publica_push() to authenticated;
grant execute on function public.registrar_push(text, text, text, text) to authenticated;
grant execute on function public.remover_push(text) to authenticated;
grant execute on function public.agendar_lembretes(jsonb) to authenticated;
grant execute on function public.lembrete_teste() to authenticated;
grant execute on function public.lembretes_status() to authenticated;

-- ---------------------------------------------------------------------------
-- Para a função enviar-lembretes (só com a senha do agendador)
-- ---------------------------------------------------------------------------

-- Marca como enviados os lembretes que chegaram na hora e devolve o que mandar.
-- Lembrete atrasado mais de 10 minutos (ex.: servidor parado) é descartado.
create or replace function public.lembretes_para_enviar(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  vapid jsonb;
  envios jsonb;
begin
  perform privado.conferir_token(p_token);

  insert into privado.config (chave, valor) values ('ultima_execucao', now()::text)
  on conflict (chave) do update set valor = excluded.valor, atualizado_em = now();

  select valor::jsonb into vapid from privado.config where chave = 'vapid';
  if vapid is null then
    return jsonb_build_object('vapid', null, 'envios', '[]'::jsonb);
  end if;

  with devidos as (
    select l.user_id, l.chave
    from public.lembretes l
    where l.enviado_em is null and l.enviar_em <= now()
    order by l.enviar_em
    limit 300
    for update skip locked
  ),
  marcados as (
    update public.lembretes l
    set enviado_em = now()
    from devidos d
    where l.user_id = d.user_id and l.chave = d.chave
    returning l.user_id, l.chave, l.enviar_em, l.titulo, l.corpo, l.url, l.validade
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'chave', m.chave,
           'titulo', m.titulo,
           'corpo', m.corpo,
           'url', m.url,
           'validade', m.validade,
           'inscricoes', (
             select coalesce(jsonb_agg(jsonb_build_object('endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth)), '[]'::jsonb)
             from public.push_inscricoes i
             where i.user_id = m.user_id
           )
         )) filter (where m.enviar_em >= now() - interval '10 minutes'), '[]'::jsonb)
  into envios
  from marcados m;

  return jsonb_build_object('vapid', vapid, 'envios', envios);
end;
$$;

-- Guarda as chaves VAPID criadas pela função (só na primeira vez) e devolve as que valem.
create or replace function public.lembretes_salvar_vapid(p_token text, p_publica text, p_privada text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform privado.conferir_token(p_token);
  if p_publica !~ '^[A-Za-z0-9_-]{87}$' or p_privada !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Chaves VAPID inválidas.' using errcode = '22023';
  end if;
  insert into privado.config (chave, valor)
  values ('vapid', jsonb_build_object('publica', p_publica, 'privada', p_privada)::text)
  on conflict (chave) do nothing;
  return (select valor::jsonb from privado.config where chave = 'vapid');
end;
$$;

-- Apaga inscrições que o serviço de push disse que não existem mais (404/410).
create or replace function public.lembretes_remover_inscricoes(p_token text, p_endpoints text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  apagadas integer;
begin
  perform privado.conferir_token(p_token);
  delete from public.push_inscricoes where endpoint = any (p_endpoints);
  get diagnostics apagadas = row_count;
  return apagadas;
end;
$$;

revoke all on function public.lembretes_para_enviar(text) from public, authenticated;
revoke all on function public.lembretes_salvar_vapid(text, text, text) from public, authenticated;
revoke all on function public.lembretes_remover_inscricoes(text, text[]) from public, authenticated;
grant execute on function public.lembretes_para_enviar(text) to anon;
grant execute on function public.lembretes_salvar_vapid(text, text, text) to anon;
grant execute on function public.lembretes_remover_inscricoes(text, text[]) to anon;

-- ---------------------------------------------------------------------------
-- Agendador: a cada minuto
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from cron.job where jobname = 'duna-lembretes') then
    perform cron.unschedule('duna-lembretes');
  end if;
  perform cron.schedule('duna-lembretes', '* * * * *', 'select privado.disparar_lembretes()');
end;
$$;
