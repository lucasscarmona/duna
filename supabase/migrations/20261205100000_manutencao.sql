-- Duna: manutenção e proteção do banco.
--
-- 1. Faxina diária (04:17 em Brasília): apaga o histórico do agendador com
--    mais de 7 dias, resumos do social com mais de 70 dias, desafios que
--    acabaram há mais de 30 dias e relatórios de erro com mais de 30 dias.
-- 2. Cota por conta: cada conta guarda até 30 MB na nuvem, e o banco para de
--    aceitar dados novos perto do limite do plano (450 MB), para não travar.
--    Gravar agora só pela função enviar_registros (que confere a cota).
-- 3. "Apagar todos os dados" deixa uma marca (perfil/reinicio) para os outros
--    aparelhos da conta também apagarem.
-- 4. Lembretes: só aceita aparelhos dos serviços de notificação conhecidos.
-- 5. Social: bloquear pessoas.
-- 6. Relatório de erros do app (sem dados da pessoa: só a mensagem do erro,
--    a tela, a versão do app e o navegador).
-- 7. Painel para acompanhar: select * from privado.painel();
--    Erros recentes: select * from privado.erros order by ultimo_em desc;
--
-- Pode rodar de novo sem problema.

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. Cota por conta
-- ---------------------------------------------------------------------------

-- Tamanho = bytes do JSON em texto (a mesma conta em todo lugar, sem depender da
-- compressão do banco).
create table if not exists privado.registros_uso (
  user_id uuid primary key references auth.users (id) on delete cascade,
  bytes bigint not null default 0,
  linhas integer not null default 0,
  atualizado_em timestamptz not null default now()
);

comment on table privado.registros_uso is 'Quanto cada conta ocupa na tabela registros (mantido por gatilhos e recalculado aos domingos).';
revoke all on table privado.registros_uso from public, anon, authenticated;
-- RLS ligado e sem regras: só as funções do banco (donas da tabela) leem e gravam aqui.
alter table privado.registros_uso enable row level security;

-- Gatilhos por comando (uma conta só atualiza uma linha por envio, não uma por item).
create or replace function privado.registros_uso_inserir()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into privado.registros_uso as u (user_id, bytes, linhas)
  select n.user_id, sum(octet_length(n.dados::text)), count(*)
  from novos n
  group by n.user_id
  on conflict (user_id) do update
    set bytes = u.bytes + excluded.bytes, linhas = u.linhas + excluded.linhas, atualizado_em = now();
  return null;
end;
$$;

create or replace function privado.registros_uso_alterar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update privado.registros_uso u
    set bytes = greatest(u.bytes + d.bytes, 0), atualizado_em = now()
  from (
    select x.user_id, sum(x.tam) as bytes
    from (
      select n.user_id, octet_length(n.dados::text)::bigint as tam from novos n
      union all
      select a.user_id, -octet_length(a.dados::text)::bigint from antigos a
    ) x
    group by x.user_id
  ) d
  where u.user_id = d.user_id;
  return null;
end;
$$;

create or replace function privado.registros_uso_apagar()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Só atualiza (nunca cria): ao excluir a conta, a linha de uso também está sendo apagada.
  update privado.registros_uso u
    set bytes = greatest(u.bytes - d.bytes, 0), linhas = greatest(u.linhas - d.linhas, 0), atualizado_em = now()
  from (
    select a.user_id, sum(octet_length(a.dados::text))::bigint as bytes, count(*)::integer as linhas
    from antigos a
    group by a.user_id
  ) d
  where u.user_id = d.user_id;
  return null;
end;
$$;

drop trigger if exists registros_uso_inserir on public.registros;
create trigger registros_uso_inserir
  after insert on public.registros
  referencing new table as novos
  for each statement execute function privado.registros_uso_inserir();

drop trigger if exists registros_uso_alterar on public.registros;
create trigger registros_uso_alterar
  after update on public.registros
  referencing old table as antigos new table as novos
  for each statement execute function privado.registros_uso_alterar();

drop trigger if exists registros_uso_apagar on public.registros;
create trigger registros_uso_apagar
  after delete on public.registros
  referencing old table as antigos
  for each statement execute function privado.registros_uso_apagar();

-- Recalcula do zero (roda na faxina de domingo; corrige qualquer diferença).
create or replace function privado.recalcular_uso()
returns void
language sql
security definer
set search_path = ''
as $$
  insert into privado.registros_uso as u (user_id, bytes, linhas)
  select r.user_id, sum(octet_length(r.dados::text)), count(*)
  from public.registros r
  group by r.user_id
  on conflict (user_id) do update
    set bytes = excluded.bytes, linhas = excluded.linhas, atualizado_em = now();
  delete from privado.registros_uso u
  where not exists (select 1 from public.registros r where r.user_id = u.user_id);
$$;

select privado.recalcular_uso();

-- Envio em lote. Só grava por cima quando o que chega é mais novo (ou igual)
-- ao que já está salvo: um aparelho com dados velhos não apaga os novos.
-- Confere a cota da conta e o espaço do banco antes de gravar.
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

-- Gravar direto na tabela não passa pela cota: só pela função acima.
drop policy if exists "Cada pessoa cria os próprios registros" on public.registros;
drop policy if exists "Cada pessoa altera os próprios registros" on public.registros;
revoke insert, update on table public.registros from anon, authenticated;

-- ---------------------------------------------------------------------------
-- 3. Apagar todos os dados (avisa os outros aparelhos)
-- ---------------------------------------------------------------------------

create or replace function public.apagar_meus_registros()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  agora timestamptz := clock_timestamp();
  apagados integer;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  delete from public.registros where user_id = quem;
  get diagnostics apagados = row_count;
  -- Marca com a hora do apagão: os outros aparelhos da conta apagam o que é de antes dela.
  insert into public.registros (user_id, colecao, id, dados, atualizado_em, excluido_em)
  values (
    quem, 'perfil', 'reinicio',
    jsonb_build_object('updatedAt', to_char(agora at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
    agora, null
  );
  perform public.social_desativar();
  return apagados;
end;
$$;

revoke all on function public.apagar_meus_registros() from public, anon;
grant execute on function public.apagar_meus_registros() to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Lembretes: só serviços de notificação conhecidos
-- ---------------------------------------------------------------------------

-- Chrome, Edge, Firefox, Safari e os navegadores baseados neles usam um destes.
create or replace function privado.push_servico_conhecido(p_endpoint text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_endpoint, '') ~ ('^https://('
    || 'fcm\.googleapis\.com|android\.googleapis\.com'
    || '|([a-z0-9-]+\.)*push\.services\.mozilla\.com'
    || '|([a-z0-9-]+\.)*push\.apple\.com'
    || '|([a-z0-9-]+\.)*notify\.windows\.com'
    || ')/');
$$;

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
  if not privado.push_servico_conhecido(p_endpoint) then
    raise exception 'Este navegador usa um serviço de notificação que o Duna não reconhece.' using errcode = '22023';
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

revoke all on function public.registrar_push(text, text, text, text) from public, anon;
grant execute on function public.registrar_push(text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 5. Social: bloquear pessoas
-- ---------------------------------------------------------------------------

-- Quem bloqueou (quem) e quem foi bloqueado. O bloqueio continua valendo mesmo
-- se a pessoa bloqueada sair do social e voltar com outro código.
create table if not exists public.social_bloqueios (
  id bigint generated always as identity primary key,
  quem uuid not null references public.social_perfis (user_id) on delete cascade,
  bloqueado uuid not null references auth.users (id) on delete cascade,
  criado_em timestamptz not null default now(),
  unique (quem, bloqueado)
);

create index if not exists social_bloqueios_bloqueado_idx on public.social_bloqueios (bloqueado);
alter table public.social_bloqueios enable row level security;
revoke all on table public.social_bloqueios from public, anon, authenticated;

-- Um dos dois bloqueou o outro?
create or replace function privado.social_bloqueio(p_x uuid, p_y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.social_bloqueios
    where (quem = p_x and bloqueado = p_y) or (quem = p_y and bloqueado = p_x)
  );
$$;

-- Bloqueia: desfaz a amizade (ou o pedido), tira os convites pendentes de
-- desafios entre os dois, e a pessoa não consegue mais achar nem pedir amizade.
create or replace function public.social_bloquear(p_codigo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := privado.social_eu();
  outro uuid := privado.social_por_codigo(p_codigo);
begin
  if outro is null then
    raise exception 'Não achamos ninguém com esse código.' using errcode = 'P0002';
  end if;
  if outro = eu then
    raise exception 'Esse é o seu próprio código.' using errcode = '22023';
  end if;
  if (select count(*) from public.social_bloqueios k where k.quem = eu) >= 500 then
    raise exception 'Você chegou ao limite de pessoas bloqueadas (500).' using errcode = '54000';
  end if;
  insert into public.social_bloqueios (quem, bloqueado) values (eu, outro) on conflict do nothing;
  delete from public.social_amizades where a = least(eu, outro) and b = greatest(eu, outro);
  delete from public.social_desafio_membros
    where not aceito and ((user_id = eu and convidado_por = outro) or (user_id = outro and convidado_por = eu));
  perform privado.social_limpar_desafios();
end;
$$;

create or replace function public.social_desbloquear(p_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  eu uuid := privado.social_eu();
begin
  delete from public.social_bloqueios k where k.id = p_id and k.quem = eu;
end;
$$;

-- Busca: quem bloqueou ou foi bloqueado não aparece.
create or replace function public.social_buscar(p_codigo text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  outro uuid := privado.social_por_codigo(p_codigo);
begin
  if outro is null or (outro <> quem and privado.social_bloqueio(quem, outro)) then
    return null;
  end if;
  return privado.social_cartao(outro) - 'sequencia' || jsonb_build_object('eu', outro = quem);
end;
$$;

-- Pede amizade. Se a outra pessoa já tinha pedido, vira amizade na hora.
create or replace function public.social_pedir(p_codigo text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  outro uuid := privado.social_por_codigo(p_codigo);
  par public.social_amizades;
begin
  -- Com bloqueio, a resposta é a mesma de um código que não existe (ninguém fica sabendo).
  if outro is null or (outro <> quem and privado.social_bloqueio(quem, outro)) then
    raise exception 'Não achamos ninguém com esse código.' using errcode = 'P0002';
  end if;
  if outro = quem then
    raise exception 'Esse é o seu próprio código.' using errcode = '22023';
  end if;

  select * into par from public.social_amizades where a = least(quem, outro) and b = greatest(quem, outro);
  if found then
    if par.aceita_em is not null then
      return 'ja_amigos';
    end if;
    if par.pedido_por = quem then
      return 'ja_pedido';
    end if;
    update public.social_amizades set aceita_em = now() where a = par.a and b = par.b;
    return 'aceito';
  end if;

  if (select count(*) from public.social_amizades where (a = quem or b = quem)) >= 150 then
    raise exception 'Você chegou ao limite de amigos e pedidos (150).' using errcode = '54000';
  end if;
  if (select count(*) from public.social_amizades where pedido_por = quem and aceita_em is null) >= 30 then
    raise exception 'Você tem muitos pedidos esperando resposta. Espere alguns serem aceitos.' using errcode = '54000';
  end if;

  insert into public.social_amizades (a, b, pedido_por) values (least(quem, outro), greatest(quem, outro), quem);
  return 'pedido';
end;
$$;

-- Tudo o que a tela de amigos precisa, numa chamada só (agora com os bloqueios).
-- p_semana: segunda-feira da semana do ranking (no dia do aparelho).
create or replace function public.social_estado(p_semana date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
<<estado>>
declare
  quem uuid := auth.uid();
  resultado jsonb;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.social_perfis where user_id = quem) then
    return jsonb_build_object('perfil', null);
  end if;
  if p_semana is null or abs(p_semana - current_date) > 400 then
    p_semana := current_date - (extract(isodow from current_date)::integer - 1);
  end if;

  with amigos as (
    select case when f.a = quem then f.b else f.a end as uid
    from public.social_amizades f
    where (f.a = quem or f.b = quem) and f.aceita_em is not null
  ),
  ranking as (
    select u.uid,
      coalesce(sum(d.previstas), 0) as previstas,
      coalesce(sum(d.feitas), 0) as feitas,
      count(d.dia) filter (where d.previstas > 0) as dias,
      count(d.dia) filter (where d.previstas > 0 and d.feitas >= 0.7 * d.previstas) as bons
    from (select quem as uid union all select uid from amigos) u
    left join public.social_dias d on d.user_id = u.uid and d.dia between p_semana and p_semana + 6
    group by u.uid
  ),
  pedidos as (
    select f.*, case when f.a = quem then f.b else f.a end as outro
    from public.social_amizades f
    where (f.a = quem or f.b = quem) and f.aceita_em is null
  ),
  meus_desafios as (
    select d.*, m.aceito as meu_aceito
    from public.social_desafios d
    join public.social_desafio_membros m on m.desafio_id = d.id and m.user_id = quem
    where d.fim >= current_date - 14
  )
  select jsonb_build_object(
    'perfil', privado.social_cartao(quem),
    'semana', p_semana,
    'ranking', coalesce((
      select jsonb_agg(privado.social_cartao(r.uid) || jsonb_build_object(
        'eu', r.uid = quem,
        'previstas', r.previstas, 'feitas', r.feitas, 'dias', r.dias, 'bons', r.bons))
      from ranking r), '[]'::jsonb),
    'recebidos', coalesce((
      select jsonb_agg(privado.social_cartao(p.outro) - 'sequencia' || jsonb_build_object('em', p.criado_em) order by p.criado_em desc)
      from pedidos p where p.pedido_por <> quem), '[]'::jsonb),
    'enviados', coalesce((
      select jsonb_agg(privado.social_cartao(p.outro) - 'sequencia' || jsonb_build_object('em', p.criado_em) order by p.criado_em desc)
      from pedidos p where p.pedido_por = quem), '[]'::jsonb),
    'desafios', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'titulo', d.titulo, 'tipo', d.tipo, 'meta', d.meta, 'inicio', d.inicio, 'fim', d.fim,
        'criador', (select p.nome from public.social_perfis p where p.user_id = d.criador),
        'aceito', d.meu_aceito,
        'membros', (
          select jsonb_agg(privado.social_cartao(m.user_id) - 'sequencia' || jsonb_build_object(
            'eu', m.user_id = quem,
            'aceito', m.aceito,
            'valor', case when m.aceito then privado.social_contribuicao(m.user_id, d.tipo, d.inicio, d.fim) else 0 end)
            order by m.aceito desc, m.entrou_em)
          from public.social_desafio_membros m
          where m.desafio_id = d.id and (m.user_id = quem or not privado.social_bloqueio(quem, m.user_id)))
      ) order by d.fim desc, d.criado_em desc)
      from meus_desafios d), '[]'::jsonb),
    'bloqueados', coalesce((
      select jsonb_agg(jsonb_build_object('id', k.id, 'nome', p.nome, 'visual', p.visual, 'em', k.criado_em) order by k.criado_em desc)
      from public.social_bloqueios k
      left join public.social_perfis p on p.user_id = k.bloqueado
      where k.quem = estado.quem), '[]'::jsonb)
  ) into resultado;

  return resultado;
end;
$$;

revoke all on function public.social_bloquear(text) from public, anon;
revoke all on function public.social_desbloquear(bigint) from public, anon;
revoke all on function public.social_buscar(text) from public, anon;
revoke all on function public.social_pedir(text) from public, anon;
revoke all on function public.social_estado(date) from public, anon;
grant execute on function public.social_bloquear(text) to authenticated;
grant execute on function public.social_desbloquear(bigint) to authenticated;
grant execute on function public.social_buscar(text) to authenticated;
grant execute on function public.social_pedir(text) to authenticated;
grant execute on function public.social_estado(date) to authenticated;

-- ---------------------------------------------------------------------------
-- 6. Relatório de erros do app
-- ---------------------------------------------------------------------------

create table if not exists privado.erros (
  id bigint generated always as identity primary key,
  mensagem text not null,
  pilha text not null default '',
  local text not null default '',
  versao text not null default '',
  navegador text not null default '',
  vezes bigint not null default 1,
  criado_em timestamptz not null default now(),
  ultimo_em timestamptz not null default now()
);

comment on table privado.erros is 'Erros do app (sem dados da pessoa). Apagados depois de 30 dias.';
create index if not exists erros_criado_em_idx on privado.erros (criado_em);
create index if not exists erros_ultimo_em_idx on privado.erros (ultimo_em);
revoke all on table privado.erros from public, anon, authenticated;
-- RLS ligado e sem regras: só as funções do banco (donas da tabela) leem e gravam aqui.
alter table privado.erros enable row level security;

-- O app chama quando algo quebra. O mesmo erro na mesma versão só soma "vezes".
-- No máximo 200 erros diferentes por dia (ninguém consegue encher o banco com isso).
create or replace function public.registrar_erro(
  p_mensagem text, p_pilha text default '', p_local text default '', p_versao text default '', p_navegador text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  msg text := left(btrim(coalesce(p_mensagem, '')), 300);
  ver text := left(coalesce(p_versao, ''), 60);
begin
  if msg = '' then
    return;
  end if;
  update privado.erros set vezes = vezes + 1, ultimo_em = now()
    where id = (
      select e.id from privado.erros e
      where e.mensagem = msg and e.versao = ver and e.ultimo_em > now() - interval '1 day'
      order by e.ultimo_em desc limit 1
    );
  if found then
    return;
  end if;
  if (select count(*) from privado.erros where criado_em > now() - interval '1 day') >= 200 then
    return;
  end if;
  insert into privado.erros (mensagem, pilha, local, versao, navegador)
  values (msg, left(coalesce(p_pilha, ''), 2000), left(coalesce(p_local, ''), 120), ver, left(coalesce(p_navegador, ''), 200));
end;
$$;

revoke all on function public.registrar_erro(text, text, text, text, text) from public;
grant execute on function public.registrar_erro(text, text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Faxina diária
-- ---------------------------------------------------------------------------

create or replace function privado.faxina()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- O agendador roda a cada minuto e guarda um registro de cada vez (~1.440 por dia).
  delete from cron.job_run_details where end_time < now() - interval '7 days';
  delete from public.social_dias where dia < current_date - 70;
  delete from public.social_desafios where fim < current_date - 30;
  delete from privado.erros where ultimo_em < now() - interval '30 days';
  -- Aos domingos, recalcula o uso de cada conta do zero (só por garantia).
  if extract(isodow from current_date) = 7 then
    perform privado.recalcular_uso();
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 7. Painel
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

revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Agendador: faxina todo dia às 07:17 UTC (04:17 em Brasília)
-- ---------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from cron.job where jobname = 'duna-faxina') then
    perform cron.unschedule('duna-faxina');
  end if;
  perform cron.schedule('duna-faxina', '17 7 * * *', 'select privado.faxina()');
end;
$$;

select privado.faxina();
