-- Quem pode criar conta: visitantes da demonstração (anônimos) e os e-mails da lista abaixo.
-- A lista fica só no banco; o e-mail de quem usa não vai para o repositório.
-- Depois de aplicar: Authentication → Auth Hooks → "Before User Created" → função public.antes_de_criar_usuario.
create table emails_permitidos (
  email text primary key check (email = lower(email))
);
alter table emails_permitidos enable row level security;

create or replace function antes_de_criar_usuario(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_email text := lower(coalesce(event->'user'->>'email', ''));
  anonimo boolean := coalesce((event->'user'->>'is_anonymous')::boolean, false);
begin
  if anonimo or v_email = '' or exists (select 1 from emails_permitidos p where p.email = v_email) then
    return '{}'::jsonb;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403,
    'message', 'Este LeadRanker é de uso pessoal. Para conhecer, use a demonstração.'
  ));
end;
$$;

grant execute on function antes_de_criar_usuario(jsonb) to supabase_auth_admin;
revoke execute on function antes_de_criar_usuario(jsonb) from public, anon, authenticated;
grant select on emails_permitidos to supabase_auth_admin;
