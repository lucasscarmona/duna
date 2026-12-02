# Modelos de e-mail

Os e-mails de conta do Duna saem por `nao-responda@meuduna.com`, via Resend (SMTP configurado no painel do Supabase). Os textos ficam aqui e são colados no painel em **Authentication → Emails → Templates**.

| Modelo no Supabase | Assunto | Arquivo |
|---|---|---|
| Confirm signup | Confirme seu e-mail no Duna | `confirmar-cadastro.html` |
| Reset password | Crie uma nova senha no Duna | `nova-senha.html` |

Os outros modelos (Invite user, Magic link, Change email address, Reauthentication) não são usados pelo app.

## Como os links funcionam

Os botões apontam direto para o app, com o token na busca:

- `https://meuduna.com/?token_hash={{ .TokenHash }}&type=email` confirma o cadastro;
- `https://meuduna.com/?token_hash={{ .TokenHash }}&type=recovery` abre a tela de nova senha.

O app lê o token (`src/sync/authLink.ts`), tira ele do endereço e chama `verifyOtp` (`src/sync/auth.ts`). Por isso:

- o link funciona em qualquer aparelho ou navegador, não só onde a conta foi criada;
- robôs que "pré-abrem" links de e-mail não gastam o token, porque não rodam o app;
- link expirado ou já usado mostra um aviso em português na tela da conta, com o botão de reenviar a confirmação.

Se o domínio mudar, troque `https://meuduna.com` nos dois arquivos. Publique o app antes de colar modelos novos: um link que o app ainda não entende não confirma nada.
