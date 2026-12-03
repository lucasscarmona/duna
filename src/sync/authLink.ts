/*
 * Links que chegam por e-mail (confirmar cadastro, criar nova senha e trocar
 * o e-mail da conta).
 *
 * Os modelos de e-mail (supabase/templates) apontam direto para o app:
 *   https://meuduna.com/?token_hash=...&type=email         (confirmar cadastro)
 *   https://meuduna.com/?token_hash=...&type=recovery      (nova senha)
 *   https://meuduna.com/?token_hash=...&type=email_change  (trocar e-mail)
 * O app troca o token por uma sessão (verifyOtp). Assim o link funciona em
 * qualquer aparelho, não só no navegador onde a conta foi criada, e robôs que
 * "pré-abrem" links de e-mail não gastam o token, porque não rodam o app.
 */

export type AuthLinkType = 'email' | 'recovery' | 'email_change';

export type AuthLink =
  | { kind: 'token'; tokenHash: string; type: AuthLinkType }
  /** O Supabase devolveu um erro no endereço (ex.: link expirado). */
  | { kind: 'error'; code: string; description: string };

const LINK_PARAMS = ['token_hash', 'type', 'error', 'error_code', 'error_description'];

/** Rota do app (HashRouter) onde o resultado do link aparece. */
export const ACCOUNT_HASH = '#/conta';

function linkType(type: string | null): AuthLinkType | null {
  if (type === 'email' || type === 'signup') return 'email';
  if (type === 'recovery' || type === 'email_change') return type;
  return null;
}

/**
 * Procura um link de e-mail no endereço. Quando acha, devolve também o
 * endereço limpo (sem o token e já na tela da conta) para trocar no histórico.
 */
export function parseAuthLink(href: string): { link: AuthLink | null; cleanUrl: string } {
  const url = new URL(href);
  const query = url.searchParams;
  // Erros podem vir no fragmento (#error=...), que não é uma rota do app.
  const fragment = url.hash && !url.hash.startsWith('#/') ? new URLSearchParams(url.hash.slice(1)) : null;
  const get = (key: string) => query.get(key) ?? fragment?.get(key) ?? null;

  let link: AuthLink | null = null;
  const tokenHash = query.get('token_hash');
  const type = linkType(query.get('type'));
  if (tokenHash && type) {
    link = { kind: 'token', tokenHash, type };
  } else if (get('error') || get('error_code') || get('error_description')) {
    link = { kind: 'error', code: get('error_code') ?? get('error') ?? '', description: get('error_description') ?? '' };
  }
  if (!link) return { link: null, cleanUrl: href };

  for (const key of LINK_PARAMS) query.delete(key);
  url.hash = ACCOUNT_HASH;
  return { link, cleanUrl: url.toString() };
}
