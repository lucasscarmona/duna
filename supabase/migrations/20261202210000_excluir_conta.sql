-- Duna: a própria pessoa exclui a conta (LGPD, art. 18).
--
-- Apaga a conta de quem está logado (auth.users) e, junto, tudo o que é dela:
-- os registros do app (public.registros, por "on delete cascade" e aqui de
-- forma explícita), as sessões e os logins vinculados (Google etc.).
--
-- Roda com os privilégios do dono da função (security definer) porque o app
-- não tem, nem deve ter, acesso à tabela de usuários. Ela só age sobre
-- auth.uid(): ninguém consegue apagar a conta de outra pessoa.

create or replace function public.excluir_minha_conta()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  quem uuid := auth.uid();
begin
  if quem is null then
    raise exception 'É preciso estar logado para excluir a conta.' using errcode = '28000';
  end if;

  delete from public.registros where user_id = quem;
  delete from auth.users where id = quem;
end;
$$;

comment on function public.excluir_minha_conta() is 'Exclui a conta de quem está logado e todos os dados dela. Não tem volta.';

revoke all on function public.excluir_minha_conta() from public, anon;
grant execute on function public.excluir_minha_conta() to authenticated;
