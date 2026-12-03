# Lembretes (Web Push)

Os lembretes do Duna chegam como notificação mesmo com o app fechado. São três tipos: antes de cada tarefa, resumo do dia e aviso da sequência. Funciona no Android e no computador (Chrome, Edge, Firefox, Safari). No iPhone, só com o Duna na tela de início (iOS 16.4 ou mais novo).

## Como funciona

```
App (cada aparelho)                Banco (Supabase)                      Edge Function
───────────────────                ────────────────                      ─────────────
liga os lembretes ──registrar_push──► push_inscricoes
monta os próximos 7 dias ─agendar_lembretes─► lembretes
                                   pg_cron, a cada minuto:
                                   privado.disparar_lembretes()
                                   (só chama se há aviso na hora) ──POST──► enviar-lembretes
                                                                          lembretes_para_enviar
                                                                          criptografa e envia ──► serviço de push
                                                                                                  do navegador
```

- **O app monta os textos.** Ele já tem a rotina, a agenda e os registros, então calcula os avisos dos próximos 7 dias (`src/domain/reminders.ts`) e manda a lista (`src/sync/push.ts`). Cada envio troca os avisos pendentes; os que já saíram nunca são reenviados.
- **O banco guarda e agenda.** A migração `20261203100000_lembretes.sql` cria as tabelas (sem acesso direto pela API), as funções do app e um job do pg_cron que roda a cada minuto. O job só chama a função quando há aviso na hora, e apaga avisos com mais de 2 dias.
- **A função envia.** `enviar-lembretes/index.ts` pega os avisos da vez, criptografa cada um para cada aparelho (RFC 8291) e assina o pedido com VAPID (RFC 8292). Aparelhos que saíram (resposta 404 ou 410) são apagados.
- **Só serviços de push conhecidos.** A função só envia para os serviços do Google (FCM), da Mozilla, da Apple e da Microsoft, por HTTPS, sem seguir redirecionamentos. Endereços de outros lugares são ignorados (e o banco nem aceita registrar). Cada envio espera no máximo 10 s, e a rodada inteira para em 100 s; o que sobrar sai no minuto seguinte.
- **Senhas.** A função e o banco conversam por um token aleatório criado pela migração, guardado no esquema `privado` (que a API não expõe). As chaves VAPID são criadas pela própria função na primeira execução e ficam no mesmo lugar. Nenhuma chave secreta precisa ser copiada ou colada.

## Instalação (uma vez, pelo painel do Supabase)

1. **Banco**: em **SQL Editor**, cole o conteúdo de `supabase/migrations/20261203100000_lembretes.sql` e rode. Pode rodar de novo sem problema.
2. **Função**: em **Edge Functions**, crie uma função nova pelo editor do painel com o nome **`enviar-lembretes`**, cole o conteúdo de `supabase/functions/enviar-lembretes/index.ts` (o arquivo inteiro, sem os testes) e publique.
3. **Desligue a verificação de JWT da função** (nas configurações dela, a opção de exigir/verificar JWT). Quem chama a função é o agendador do banco, que se identifica pelo token próprio. Sem isso, a função responde 401.
4. **Confira**: abrir `https://hccbndvaesmoygqzzqfc.supabase.co/functions/v1/enviar-lembretes` no navegador mostra "A função de lembretes do Duna está no ar.". Em até 1 minuto a função cria as chaves VAPID sozinha.
5. **No app**: Configurações → Lembretes → ligar → **Mandar um teste**.

Para atualizar a função depois, cole a versão nova no mesmo editor e publique de novo.

## Se não chegar

O botão de teste já avisa os casos mais comuns (função não encontrada, JWT ligado). Para ver as últimas respostas da função, rode no SQL Editor:

```sql
select created, status_code, content from net._http_response order by created desc limit 5;
select chave, atualizado_em from privado.config;
```

- `status_code` 404: a função não existe ou tem outro nome.
- `status_code` 401: a verificação de JWT ainda está ligada (ou o token mudou: rode a migração de novo e publique a função).
- Nenhuma linha: o job não rodou. Confira em **Integrations → Cron** (ou `select * from cron.job;`) se `duna-lembretes` existe.
- Tudo 200 e nada chega: confira se as notificações do Duna estão liberadas no aparelho (e no modo "não perturbe").
- `content` com `"ignoradas"` maior que zero: há inscrições de um serviço de push que a função não conhece. Se for um navegador novo e legítimo, o endereço dele precisa entrar na lista (`PUSH_HOST` na função e `privado.push_servico_conhecido` na migração `20261205100000_manutencao.sql`).

## Testes

`index.test.ts` roda no Vitest com o resto do projeto (`npm test`): confere a criptografia contra o exemplo do RFC 8291, a assinatura VAPID e o fluxo da função com o banco simulado.
