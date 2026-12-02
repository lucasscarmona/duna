-- Duna: dados de cada pessoa na nuvem.
--
-- Cada linha é um item salvo pelo app (configurações, personagem, tarefa da
-- rotina, registro do dia, lançamento de XP, item da agenda, nota). O app
-- guarda o item inteiro em `dados` e sincroniza por "última alteração vence".
-- As regras (RLS) garantem que cada pessoa só lê e altera as próprias linhas.

create table if not exists public.registros (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  colecao text not null check (colecao in ('perfil', 'rotinas', 'blocos', 'registros_dia', 'extrato', 'agenda', 'notas')),
  id text not null check (char_length(id) between 1 and 200),
  dados jsonb not null check (pg_column_size(dados) <= 1048576),
  atualizado_em timestamptz not null,
  excluido_em timestamptz,
  servidor_em timestamptz not null default now(),
  primary key (user_id, colecao, id)
);

comment on table public.registros is 'Itens do app Duna por pessoa. Sincronização: última alteração (atualizado_em) vence.';
comment on column public.registros.servidor_em is 'Relógio do servidor na última gravação; usado para buscar só o que mudou.';

create index if not exists registros_mudancas_idx on public.registros (user_id, servidor_em);

alter table public.registros enable row level security;

drop policy if exists "Cada pessoa lê os próprios registros" on public.registros;
create policy "Cada pessoa lê os próprios registros" on public.registros
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Cada pessoa cria os próprios registros" on public.registros;
create policy "Cada pessoa cria os próprios registros" on public.registros
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "Cada pessoa altera os próprios registros" on public.registros;
create policy "Cada pessoa altera os próprios registros" on public.registros
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "Cada pessoa apaga os próprios registros" on public.registros;
create policy "Cada pessoa apaga os próprios registros" on public.registros
  for delete to authenticated using (user_id = (select auth.uid()));

revoke all on table public.registros from anon, public;
grant select, insert, update, delete on table public.registros to authenticated;

-- O carimbo do servidor é sempre o relógio do banco (nunca o do aparelho).
create or replace function public.registros_carimbar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.servidor_em := clock_timestamp();
  return new;
end;
$$;

drop trigger if exists registros_carimbo on public.registros;
create trigger registros_carimbo
  before insert or update on public.registros
  for each row execute function public.registros_carimbar();

-- Envio em lote. Só grava por cima quando o que chega é mais novo (ou igual)
-- ao que já está salvo: um aparelho com dados velhos não apaga os novos.
create or replace function public.enviar_registros(lote jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  gravados integer;
begin
  if auth.uid() is null then
    raise exception 'É preciso estar conectado.' using errcode = '42501';
  end if;
  if jsonb_typeof(lote) <> 'array' or jsonb_array_length(lote) > 1000 then
    raise exception 'Lote inválido.' using errcode = '22023';
  end if;

  insert into public.registros (user_id, colecao, id, dados, atualizado_em, excluido_em)
  select auth.uid(), r.colecao, r.id, r.dados, r.atualizado_em, r.excluido_em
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

-- Apagar todos os dados da própria conta (botão em Configurações).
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
  return apagados;
end;
$$;

revoke all on function public.apagar_meus_registros() from public, anon;
grant execute on function public.apagar_meus_registros() to authenticated;
