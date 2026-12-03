-- Duna: amigos, ranking semanal por constância e desafios em grupo.
--
-- Privacidade por padrão:
-- - O social só existe para quem ativa (cria um perfil social). Sem perfil,
--   ninguém encontra nem vê nada da pessoa.
-- - Amigos veem: o nome escolhido para o social, o visual do personagem, o
--   nível, a sequência e, por dia, só números (tarefas que contavam, quanto
--   foi cumprido, minutos de foco, hábitos cumpridos). Nunca os nomes das
--   tarefas, a agenda ou as notas.
-- - As tabelas não têm acesso direto pela API: tudo passa pelas funções abaixo,
--   que só devolvem o que é da própria pessoa ou dos amigos aceitos.
-- - Desativar o social (ou excluir a conta) apaga perfil, amizades, dias e
--   participações.
--
-- Pode rodar de novo sem problema.

-- ---------------------------------------------------------------------------
-- Tabelas
-- ---------------------------------------------------------------------------

create table if not exists public.social_perfis (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- Código de amigo: 8 letras e números sem os que se confundem (I, O, 0, 1).
  codigo text not null unique check (codigo ~ '^[A-HJ-NP-Z2-9]{8}$'),
  nome text not null check (char_length(nome) between 1 and 20),
  visual jsonb not null default '{}'::jsonb check (jsonb_typeof(visual) = 'object' and pg_column_size(visual) <= 2048),
  nivel integer not null default 1 check (nivel between 1 and 999),
  sequencia integer not null default 0 check (sequencia between 0 and 100000),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

comment on table public.social_perfis is 'Perfil social (opcional) de quem ativou amigos no Duna.';

-- Uma linha por par de pessoas (a < b): pedido pendente ou amizade aceita.
create table if not exists public.social_amizades (
  a uuid not null references public.social_perfis (user_id) on delete cascade,
  b uuid not null references public.social_perfis (user_id) on delete cascade,
  pedido_por uuid not null,
  criado_em timestamptz not null default now(),
  aceita_em timestamptz,
  primary key (a, b),
  check (a < b),
  check (pedido_por = a or pedido_por = b)
);

create index if not exists social_amizades_b_idx on public.social_amizades (b);

-- Resumo de cada dia (só números). O app manda as últimas semanas.
create table if not exists public.social_dias (
  user_id uuid not null references public.social_perfis (user_id) on delete cascade,
  dia date not null,
  -- Tarefas que contavam (as puladas com motivo não contam; hoje, só as que já começaram).
  previstas smallint not null check (previstas between 0 and 200),
  -- Quanto foi cumprido (parcial vale meio).
  feitas numeric(5, 1) not null check (feitas >= 0 and feitas <= previstas),
  -- Tarefas feitas por inteiro.
  tarefas smallint not null check (tarefas between 0 and 200),
  foco_min smallint not null check (foco_min between 0 and 1440),
  habitos smallint not null check (habitos between 0 and 500),
  atualizado_em timestamptz not null default now(),
  primary key (user_id, dia)
);

create table if not exists public.social_desafios (
  id uuid primary key default gen_random_uuid(),
  criador uuid references public.social_perfis (user_id) on delete set null,
  titulo text not null check (char_length(titulo) between 1 and 40),
  tipo text not null check (tipo in ('dias_bons', 'tarefas', 'foco', 'habitos')),
  meta integer not null check (meta between 1 and 100000),
  inicio date not null,
  fim date not null,
  criado_em timestamptz not null default now(),
  check (fim >= inicio and fim - inicio <= 30)
);

create table if not exists public.social_desafio_membros (
  desafio_id uuid not null references public.social_desafios (id) on delete cascade,
  user_id uuid not null references public.social_perfis (user_id) on delete cascade,
  aceito boolean not null default false,
  convidado_por uuid,
  entrou_em timestamptz not null default now(),
  primary key (desafio_id, user_id)
);

create index if not exists social_desafio_membros_user_idx on public.social_desafio_membros (user_id);

-- Nada de acesso direto: só pelas funções.
alter table public.social_perfis enable row level security;
alter table public.social_amizades enable row level security;
alter table public.social_dias enable row level security;
alter table public.social_desafios enable row level security;
alter table public.social_desafio_membros enable row level security;
revoke all on table public.social_perfis, public.social_amizades, public.social_dias, public.social_desafios, public.social_desafio_membros
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Funções internas
-- ---------------------------------------------------------------------------

create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

-- Quem está logado e com o social ativo (ou erro).
create or replace function privado.social_eu()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.social_perfis where user_id = quem) then
    raise exception 'Ative o Duna social primeiro.' using errcode = 'P0001', hint = 'social_inativo';
  end if;
  return quem;
end;
$$;

-- Código digitado → pessoa (aceita minúsculas, espaços e hífen).
create or replace function privado.social_por_codigo(p_codigo text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select user_id from public.social_perfis
  where codigo = upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
$$;

-- Os dois são amigos (pedido aceito)?
create or replace function privado.social_amigos(p_x uuid, p_y uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.social_amizades
    where a = least(p_x, p_y) and b = greatest(p_x, p_y) and aceita_em is not null
  );
$$;

-- Desafios sem ninguém dentro somem.
create or replace function privado.social_limpar_desafios()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.social_desafios d
  where not exists (select 1 from public.social_desafio_membros m where m.desafio_id = d.id);
$$;

-- Perfil público (o que um amigo vê).
create or replace function privado.social_cartao(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object('codigo', p.codigo, 'nome', p.nome, 'visual', p.visual, 'nivel', p.nivel, 'sequencia', p.sequencia)
  from public.social_perfis p where p.user_id = p_user;
$$;

revoke all on all functions in schema privado from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ativar, publicar e desativar
-- ---------------------------------------------------------------------------

create or replace function public.social_ativar(p_nome text, p_visual jsonb, p_nivel integer, p_sequencia integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
  alfabeto constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  cod text;
  tentativa integer := 0;
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  p_nome := btrim(coalesce(p_nome, ''));
  if char_length(p_nome) not between 1 and 20 then
    raise exception 'O nome precisa ter de 1 a 20 caracteres.' using errcode = '22023';
  end if;

  if exists (select 1 from public.social_perfis where user_id = quem) then
    update public.social_perfis
      set nome = p_nome, visual = coalesce(p_visual, '{}'::jsonb), nivel = p_nivel, sequencia = p_sequencia, atualizado_em = now()
      where user_id = quem;
  else
    loop
      tentativa := tentativa + 1;
      cod := '';
      -- 8 sorteios independentes; 256 é múltiplo de 32, então todas as letras têm a mesma chance.
      for i in 1..8 loop
        cod := cod || substr(alfabeto, (get_byte(decode(substr(replace(gen_random_uuid()::text, '-', ''), 1, 2), 'hex'), 0) % 32) + 1, 1);
      end loop;
      begin
        insert into public.social_perfis (user_id, codigo, nome, visual, nivel, sequencia)
        values (quem, cod, p_nome, coalesce(p_visual, '{}'::jsonb), p_nivel, p_sequencia);
        exit;
      exception when unique_violation then
        if tentativa >= 5 then
          raise;
        end if;
      end;
    end loop;
  end if;

  return privado.social_cartao(quem);
end;
$$;

-- Atualiza o perfil e os dias. Devolve false quando o social não está ativo.
create or replace function public.social_publicar(p_nome text, p_visual jsonb, p_nivel integer, p_sequencia integer, p_dias jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.social_perfis where user_id = quem) then
    return false;
  end if;
  if jsonb_typeof(coalesce(p_dias, '[]'::jsonb)) <> 'array' or jsonb_array_length(coalesce(p_dias, '[]'::jsonb)) > 70 then
    raise exception 'Lista de dias inválida.' using errcode = '22023';
  end if;

  p_nome := btrim(coalesce(p_nome, ''));
  update public.social_perfis
    set nome = case when char_length(p_nome) between 1 and 20 then p_nome else nome end,
        visual = coalesce(p_visual, visual),
        nivel = p_nivel,
        sequencia = p_sequencia,
        atualizado_em = now()
    where user_id = quem;

  -- Números fora da faixa são ajustados (um aparelho com erro não trava o envio).
  insert into public.social_dias (user_id, dia, previstas, feitas, tarefas, foco_min, habitos)
  select quem, d.dia, v.previstas,
    least(greatest(round(coalesce(d.feitas, 0) * 2) / 2, 0), v.previstas),
    least(greatest(coalesce(d.tarefas, 0), 0), 200),
    least(greatest(coalesce(d.foco_min, 0), 0), 1440),
    least(greatest(coalesce(d.habitos, 0), 0), 500)
  from jsonb_to_recordset(coalesce(p_dias, '[]'::jsonb))
    as d(dia date, previstas integer, feitas numeric, tarefas integer, foco_min integer, habitos integer)
  cross join lateral (select least(greatest(coalesce(d.previstas, 0), 0), 200) as previstas) v
  where d.dia between current_date - 70 and current_date + 2
  on conflict (user_id, dia) do update
    set previstas = excluded.previstas,
        feitas = excluded.feitas,
        tarefas = excluded.tarefas,
        foco_min = excluded.foco_min,
        habitos = excluded.habitos,
        atualizado_em = now();

  -- Guarda só os últimos ~2 meses.
  delete from public.social_dias where user_id = quem and dia < current_date - 70;
  return true;
end;
$$;

-- Sai do social: apaga perfil, amizades, dias e participações.
create or replace function public.social_desativar()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
begin
  if quem is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  delete from public.social_perfis where user_id = quem;
  perform privado.social_limpar_desafios();
end;
$$;

-- ---------------------------------------------------------------------------
-- Amigos
-- ---------------------------------------------------------------------------

-- Mostra quem é o dono de um código, antes de mandar o pedido.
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
  if outro is null then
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
  if outro is null then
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

-- Aceita ou recusa um pedido recebido.
create or replace function public.social_responder(p_codigo text, p_aceitar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  outro uuid := privado.social_por_codigo(p_codigo);
begin
  if outro is null then
    raise exception 'Esse pedido não existe mais.' using errcode = 'P0002';
  end if;
  if p_aceitar then
    update public.social_amizades set aceita_em = now()
      where a = least(quem, outro) and b = greatest(quem, outro) and pedido_por = outro and aceita_em is null;
  else
    delete from public.social_amizades
      where a = least(quem, outro) and b = greatest(quem, outro) and pedido_por = outro and aceita_em is null;
  end if;
  if not found then
    raise exception 'Esse pedido não existe mais.' using errcode = 'P0002';
  end if;
end;
$$;

-- Desfaz a amizade ou cancela um pedido (enviado ou recebido).
create or replace function public.social_remover(p_codigo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  outro uuid := privado.social_por_codigo(p_codigo);
begin
  if outro is null then
    return;
  end if;
  delete from public.social_amizades where a = least(quem, outro) and b = greatest(quem, outro);
end;
$$;

-- ---------------------------------------------------------------------------
-- Desafios em grupo
-- ---------------------------------------------------------------------------

-- Quanto uma pessoa somou num desafio.
create or replace function privado.social_contribuicao(p_user uuid, p_tipo text, p_inicio date, p_fim date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(case p_tipo
    when 'dias_bons' then count(*) filter (where previstas > 0 and feitas >= 0.7 * previstas)
    when 'tarefas' then sum(tarefas)
    when 'foco' then sum(foco_min)
    when 'habitos' then sum(habitos)
  end, 0)::integer
  from public.social_dias
  where user_id = p_user and dia between p_inicio and p_fim;
$$;

revoke all on function privado.social_contribuicao(uuid, text, date, date) from public, anon, authenticated;

create or replace function public.social_criar_desafio(
  p_titulo text, p_tipo text, p_meta integer, p_inicio date, p_fim date, p_convidados text[]
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  novo uuid;
  cod text;
  outro uuid;
begin
  p_titulo := btrim(coalesce(p_titulo, ''));
  if p_tipo is null or p_tipo not in ('dias_bons', 'tarefas', 'foco', 'habitos') then
    raise exception 'Tipo de desafio inválido.' using errcode = '22023';
  end if;
  if p_meta is null or p_meta not between 1 and 100000 then
    raise exception 'Escolha uma meta entre 1 e 100.000.' using errcode = '22023';
  end if;
  if char_length(p_titulo) not between 1 and 40 then
    raise exception 'O nome do desafio precisa ter de 1 a 40 caracteres.' using errcode = '22023';
  end if;
  if p_inicio is null or p_fim is null or p_inicio < current_date - 2 or p_inicio > current_date + 30 then
    raise exception 'Escolha um início entre hoje e os próximos 30 dias.' using errcode = '22023';
  end if;
  if p_fim < p_inicio or p_fim - p_inicio > 30 then
    raise exception 'Um desafio dura de 1 a 31 dias.' using errcode = '22023';
  end if;
  if coalesce(array_length(p_convidados, 1), 0) > 9 then
    raise exception 'Dá para convidar até 9 amigos por desafio.' using errcode = '22023';
  end if;
  if (select count(*) from public.social_desafio_membros m join public.social_desafios d on d.id = m.desafio_id
      where m.user_id = quem and d.fim >= current_date - 1) >= 10 then
    raise exception 'Você já está em 10 desafios. Termine ou saia de algum antes de criar outro.' using errcode = '54000';
  end if;

  insert into public.social_desafios (criador, titulo, tipo, meta, inicio, fim)
  values (quem, p_titulo, p_tipo, p_meta, p_inicio, p_fim)
  returning id into novo;
  insert into public.social_desafio_membros (desafio_id, user_id, aceito, convidado_por) values (novo, quem, true, quem);

  foreach cod in array coalesce(p_convidados, '{}') loop
    outro := privado.social_por_codigo(cod);
    if outro is null or outro = quem or not privado.social_amigos(quem, outro) then
      continue;
    end if;
    insert into public.social_desafio_membros (desafio_id, user_id, aceito, convidado_por)
    values (novo, outro, false, quem)
    on conflict do nothing;
  end loop;

  return novo;
end;
$$;

-- Quem já está no desafio chama mais amigos (até 10 pessoas no total).
create or replace function public.social_convidar_desafio(p_id uuid, p_convidados text[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
  cod text;
  outro uuid;
  n integer := 0;
begin
  if not exists (
    select 1 from public.social_desafio_membros m join public.social_desafios d on d.id = m.desafio_id
    where m.desafio_id = p_id and m.user_id = quem and m.aceito and d.fim >= current_date - 1
  ) then
    raise exception 'Esse desafio não está disponível.' using errcode = 'P0002';
  end if;
  foreach cod in array coalesce(p_convidados, '{}') loop
    outro := privado.social_por_codigo(cod);
    if outro is null or outro = quem or not privado.social_amigos(quem, outro) then
      continue;
    end if;
    if (select count(*) from public.social_desafio_membros where desafio_id = p_id) >= 10 then
      exit;
    end if;
    insert into public.social_desafio_membros (desafio_id, user_id, aceito, convidado_por)
    values (p_id, outro, false, quem)
    on conflict do nothing;
    if found then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Aceita o convite (true) ou sai do desafio (false).
create or replace function public.social_responder_desafio(p_id uuid, p_aceitar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := privado.social_eu();
begin
  if p_aceitar then
    update public.social_desafio_membros set aceito = true, entrou_em = now() where desafio_id = p_id and user_id = quem;
  else
    delete from public.social_desafio_membros where desafio_id = p_id and user_id = quem;
  end if;
  if not found then
    raise exception 'Esse desafio não está disponível.' using errcode = 'P0002';
  end if;
  perform privado.social_limpar_desafios();
end;
$$;

-- ---------------------------------------------------------------------------
-- Tudo o que a tela de amigos precisa, numa chamada só
-- ---------------------------------------------------------------------------

-- p_semana: segunda-feira da semana do ranking (no dia do aparelho).
create or replace function public.social_estado(p_semana date)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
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
          from public.social_desafio_membros m where m.desafio_id = d.id)
      ) order by d.fim desc, d.criado_em desc)
      from meus_desafios d), '[]'::jsonb)
  ) into resultado;

  return resultado;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permissões das funções
-- ---------------------------------------------------------------------------

revoke all on function public.social_ativar(text, jsonb, integer, integer) from public, anon;
revoke all on function public.social_publicar(text, jsonb, integer, integer, jsonb) from public, anon;
revoke all on function public.social_desativar() from public, anon;
revoke all on function public.social_buscar(text) from public, anon;
revoke all on function public.social_pedir(text) from public, anon;
revoke all on function public.social_responder(text, boolean) from public, anon;
revoke all on function public.social_remover(text) from public, anon;
revoke all on function public.social_criar_desafio(text, text, integer, date, date, text[]) from public, anon;
revoke all on function public.social_convidar_desafio(uuid, text[]) from public, anon;
revoke all on function public.social_responder_desafio(uuid, boolean) from public, anon;
revoke all on function public.social_estado(date) from public, anon;

grant execute on function public.social_ativar(text, jsonb, integer, integer) to authenticated;
grant execute on function public.social_publicar(text, jsonb, integer, integer, jsonb) to authenticated;
grant execute on function public.social_desativar() to authenticated;
grant execute on function public.social_buscar(text) to authenticated;
grant execute on function public.social_pedir(text) to authenticated;
grant execute on function public.social_responder(text, boolean) to authenticated;
grant execute on function public.social_remover(text) to authenticated;
grant execute on function public.social_criar_desafio(text, text, integer, date, date, text[]) to authenticated;
grant execute on function public.social_convidar_desafio(uuid, text[]) to authenticated;
grant execute on function public.social_responder_desafio(uuid, boolean) to authenticated;
grant execute on function public.social_estado(date) to authenticated;

-- ---------------------------------------------------------------------------
-- "Apagar meus dados da nuvem" também apaga o social.
-- ---------------------------------------------------------------------------

create or replace function public.apagar_meus_registros()
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  apagados integer;
begin
  if auth.uid() is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  delete from public.registros where user_id = auth.uid();
  get diagnostics apagados = row_count;
  perform public.social_desativar();
  return apagados;
end;
$$;

revoke all on function public.apagar_meus_registros() from public, anon;
grant execute on function public.apagar_meus_registros() to authenticated;
