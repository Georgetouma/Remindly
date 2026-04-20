-- Supabase Vault helper RPCs callable from the app (service role only)
-- These wrap vault.create_secret / vault.update_secret for key-value usage.

create or replace function vault_upsert_secret(key text, secret text)
returns void
language plpgsql
security definer
as $$
declare
  existing_id uuid;
begin
  select id into existing_id from vault.secrets where name = key limit 1;

  if existing_id is null then
    perform vault.create_secret(secret, key);
  else
    perform vault.update_secret(existing_id, secret);
  end if;
end;
$$;

create or replace function vault_get_secret(key text)
returns text
language plpgsql
security definer
as $$
declare
  result text;
begin
  select decrypted_secret into result
  from vault.decrypted_secrets
  where name = key
  limit 1;

  return result;
end;
$$;

-- Revoke public access; only service role can call these
revoke execute on function vault_upsert_secret(text, text) from public, anon, authenticated;
revoke execute on function vault_get_secret(text) from public, anon, authenticated;
