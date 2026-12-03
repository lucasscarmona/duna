import { describe, expect, it } from 'vitest';
import { parseAuthLink } from './authLink';

describe('parseAuthLink', () => {
  it('lê o link de confirmação e leva para a tela da conta sem o token', () => {
    const { link, cleanUrl } = parseAuthLink('https://meuduna.com/?token_hash=pkce_abc123&type=email');
    expect(link).toEqual({ kind: 'token', tokenHash: 'pkce_abc123', type: 'email' });
    expect(cleanUrl).toBe('https://meuduna.com/#/conta');
  });

  it('lê o link de nova senha', () => {
    const { link } = parseAuthLink('https://meuduna.com/?token_hash=abc&type=recovery#/');
    expect(link).toEqual({ kind: 'token', tokenHash: 'abc', type: 'recovery' });
  });

  it('lê o link de troca de e-mail', () => {
    const { link, cleanUrl } = parseAuthLink('https://meuduna.com/?token_hash=xyz&type=email_change');
    expect(link).toEqual({ kind: 'token', tokenHash: 'xyz', type: 'email_change' });
    expect(cleanUrl).toBe('https://meuduna.com/#/conta');
  });

  it('aceita o tipo antigo "signup" como confirmação de e-mail', () => {
    expect(parseAuthLink('https://meuduna.com/?token_hash=abc&type=signup').link).toMatchObject({ type: 'email' });
  });

  it('ignora tipos que o app não usa', () => {
    const href = 'https://meuduna.com/?token_hash=abc&type=invite';
    expect(parseAuthLink(href)).toEqual({ link: null, cleanUrl: href });
  });

  it('não mexe em endereços comuns nem no código do login', () => {
    const href = 'https://meuduna.com/?code=xyz#/rotina';
    expect(parseAuthLink(href)).toEqual({ link: null, cleanUrl: href });
  });

  it('lê erros do Supabase na busca e no fragmento', () => {
    const both = parseAuthLink(
      'https://meuduna.com/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired#error=access_denied&error_code=otp_expired',
    );
    expect(both.link).toEqual({ kind: 'error', code: 'otp_expired', description: 'Email link is invalid or has expired' });
    expect(both.cleanUrl).toBe('https://meuduna.com/#/conta');

    const hashOnly = parseAuthLink('https://meuduna.com/#error=access_denied&error_description=Link+expired');
    expect(hashOnly.link).toEqual({ kind: 'error', code: 'access_denied', description: 'Link expired' });
  });

  it('mantém outros parâmetros e o caminho base', () => {
    const { cleanUrl } = parseAuthLink('https://lucasscarmona.github.io/duna/?utm=x&token_hash=a&type=email');
    expect(cleanUrl).toBe('https://lucasscarmona.github.io/duna/?utm=x#/conta');
  });
});
