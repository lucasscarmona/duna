<p align="center">
  <img src="public/icons/icon-192.png" width="96" height="96" alt="Ícone do Duna: ampulheta com dunas de areia">
</p>

<h1 align="center">Duna</h1>

<p align="center">Rotina, agenda e notas com cara de jogo. Cada tarefa concluída rende XP e faz seu personagem evoluir.</p>

---

## O que já dá para fazer

- **Hoje**: a tarefa de agora com o tempo restante, a lista do dia com checkbox, nível, XP, sequência e Âmbar. Tarefas de ontem esquecidas ainda podem ser marcadas.
- **Rotina**
  - **Montar**: grade semanal estilo calendário. Arraste para criar, mova as tarefas e puxe a borda para mudar a duração. Cada tarefa tem cor, ícone, categoria e dificuldade. Também tem "copiar dia", modelos prontos e a carga horária por categoria.
  - **Semana**: tabela com os 7 dias e um checkbox por tarefa (feita, parcial ou pulada com motivo), porcentagem por dia e histórico das semanas anteriores.
- **Agenda**: provas, projetos, entregas, compromissos e lembretes. Você escolhe a prioridade e o Duna calcula a urgência pelo prazo. Os itens ficam agrupados por horizonte, e o topo mostra os 3 mais urgentes ("Foco agora"). Provas e projetos com etapas viram **chefões** com barra de vida.
- **Notas**: blocos de nota com emoji, cor, etiquetas, nota fixada, busca, checklist e lixeira de 30 dias.
- **Personagem**: pixel art customizável (pele, cabelo, túnica, lenço), níveis, títulos por faixa de nível, atributos por área da vida e extrato de XP.
  - **Loja**: gaste Âmbar em chapéus, acessórios, companheiros (escaravelho, feneco, falcão) e cenários, em escudos que protegem a sequência e em recompensas que você mesmo cria (ex.: 1 episódio de série = 80 Âmbar).
  - **Conquistas**: 23 medalhas de bronze, prata e ouro, como 7 dias seguidos, 100 tarefas e a primeira prova vencida. Cada uma rende Âmbar.
  - **Estatísticas**: semana ou mês com XP por dia, quanto da rotina foi feito em cada dia, horas por categoria e evolução do XP.
- **Lembretes**: notificação antes de cada tarefa (e dos compromissos da agenda com horário), resumo do dia de manhã e aviso à noite quando a sequência está em risco. Cada aparelho liga os seus em Configurações, e os horários valem para a conta toda. Funciona no Android e no computador; no iPhone, com o Duna na tela de início (iOS 16.4 ou mais novo).
- **Configurações**: hora em que o dia vira, início da semana, grade da rotina, menos animações e backup (baixar e restaurar).
- **Conta na nuvem**: criar conta com e-mail e senha ou com o Google, entrar, recuperar a senha e sair. Os e-mails de confirmação e de nova senha saem em português por `nao-responda@meuduna.com`. Dá para confirmar pelo celular: a tela onde a conta foi criada entra sozinha. A própria pessoa pode excluir a conta e todos os dados. Os dados sincronizam entre aparelhos e funcionam offline: as mudanças são enviadas quando a internet volta.
- **Privacidade**: política em [meuduna.com/privacidade](https://meuduna.com/privacidade/), seguindo a LGPD.
- **PWA**: instala no celular e no computador e funciona offline.

Os dados ficam no aparelho (IndexedDB) e, com conta, também no Supabase. A sincronização usa "última alteração vence" por item.

## Regras do jogo

| | |
|---|---|
| XP de uma tarefa | 4 + 1 a cada 6 min (até 2 h) × dificuldade (leve 0,75 · normal 1 · difícil 1,5) |
| Parcial / pulada com motivo | metade do XP / 0 XP, sem quebrar a sequência |
| Dia perfeito (mín. 3 tarefas) | +15 XP e +5 Âmbar |
| Sequência | dias com pelo menos 70% da rotina cumprida |
| Escudo | 100 Âmbar, no máximo 2 guardados. Segura a sequência num dia abaixo de 70% |
| Itens da loja | 120 a 900 Âmbar, comprados uma vez; alguns pedem nível mínimo |
| Conquistas | 23, rendem de 10 a 400 Âmbar cada e nunca se perdem |
| Agenda | 10 a 75 XP por item, pela prioridade e pelo tipo (teto de 150 XP por dia) |
| Chefão derrotado | +20 XP e +20 Âmbar |
| Âmbar | 1 a cada 3 XP + 50 por nível |
| Ninguém perde XP | desmarcar no mesmo dia só devolve o que a tarefa deu |

## Rodando localmente

Requer Node 22 ou mais novo.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes da lógica (Vitest)
npm run typecheck  # TypeScript
npm run lint       # ESLint
npm run build      # versão de produção em dist/
```

`npm run icons` gera de novo os PNGs do ícone a partir dos SVGs em `public/` (usa o Chromium do Playwright).

## Estrutura

```
src/
  domain/      regras puras e testadas: XP, níveis, rotina versionada, sequência e escudos, urgência, notas, loja, conquistas, estatísticas
  store/       estado (Zustand + Immer), persistência no IndexedDB, ações
  sync/        login (Supabase Auth), sincronização com a nuvem e lembretes (push)
  features/    telas: today, routine, agenda, notes, character (com loja e conquistas), stats, settings, onboarding
  components/  layout, ícones, logo e componentes de interface
  game/        personagem, itens e cenários em pixel art
supabase/migrations/  tabelas, regras de acesso (RLS) e agendador do banco
supabase/functions/   função que envia os lembretes (Edge Function, sem dependências)
supabase/templates/   modelos dos e-mails de conta (colados no painel do Supabase)
public/push-sw.js     parte do service worker que mostra as notificações
privacidade/   página estática da política de privacidade
docs/PLANO.md  visão geral, decisões e fases
```

## Publicação

Um push no `main` publica o site no GitHub Pages pelo workflow `deploy.yml`, no endereço [meuduna.com](https://meuduna.com). O workflow descobre sozinho se o site está no domínio próprio ou em `lucasscarmona.github.io/duna` e ajusta os caminhos. O CI roda tipos, lint, testes e build em todo push.

## Tecnologias

React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, TipTap, vite-plugin-pwa e Vitest. Lembretes com Web Push (VAPID), pg_cron e uma Edge Function do Supabase. Fontes: Sora, Inter e Pixelify Sans, servidas pelo próprio app.
