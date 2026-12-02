import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/*
 * Endereço e chave PÚBLICA (publishable) do projeto no Supabase. Elas foram
 * feitas para ficar no código do site: a proteção dos dados vem das regras de
 * acesso (RLS) do banco, que só deixam cada pessoa ler e alterar o que é dela.
 * Nunca coloque aqui a chave secreta (service_role / secret).
 */
export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://hccbndvaesmoygqzzqfc.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_Dv0auH95Vl4P5n5EhT9CcA_n_e5yTit';

let client: SupabaseClient | null = null;

export function getClient(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        storageKey: 'duna-auth',
      },
    });
  }
  return client;
}

/** Endereço do app para os links de e-mail (confirmação e nova senha). */
export function siteUrl(): string {
  return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}
