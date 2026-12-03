# Duna: plano do projeto

Este documento registra o plano aprovado, as decisões tomadas e o que cada fase entrega.

## Visão

Um app de organização pessoal (rotina por horário, agenda e notas) com um sistema de jogo: cada tarefa concluída rende XP, o personagem sobe de nível e ganha recompensas. A identidade é "noite no deserto": fundo azul-noite, areia dourada como cor principal, poente e oásis como apoio e lilás do crepúsculo para XP.

## Decisões

| # | Decisão | Escolha |
|---|---|---|
| 1 | Objetivo | Aberto ao público e gratuito, preparado para crescer. Se um dia for cobrado, a hospedagem sai do GitHub Pages |
| 2 | Logo | Ampulheta com dunas (conceito B) |
| 3 | Paleta | Fixa, como no quadro de identidade visual |
| 4 | Personagem | Pixel art desenhada em código, em camadas |
| 5 | Login | E-mail e senha + Google (Fase 2) |
| 6 | Punições | Nenhuma perda de XP. Um "modo difícil" opcional pode vir depois |
| 7 | Marcar dias passados | Até o fim do dia seguinte; depois o dia fecha |
| 8 | Tarefas sobrepostas | Permitidas, lado a lado, com aviso |
| 9 | Sem internet | O app abre e marca tarefas offline; sincroniza depois (Fase 2) |
| 10 | Início da semana | Segunda-feira (configurável) |
| 11 | Idioma | Português, com o código preparado para tradução |
| 12 | Endereço | `meuduna.com` (domínio próprio, registrado na Hostinger), servido pelo GitHub Pages |
| 13 | Nomes do jogo | Moeda Âmbar; títulos Viajante → Nômade → Guia das Areias → Sentinela do Oásis → Estrela-Guia → Lenda das Dunas; mascote feneco |
| 14 | Social | Entra numa fase própria: só amigos, ranking por constância (% da rotina e sequência, não XP bruto), privacidade por padrão |
| 15 | Termos de uso | Página própria (`/termos/`), em linguagem simples, com o limite de 30 MB por conta e as regras do social |
| 16 | Espaço na nuvem | 30 MB por conta, conferido no servidor; o banco recusa dados novos perto de 450 MB para não travar no plano grátis |

## Plataforma e arquitetura

- **PWA**: um site que instala no celular e no computador, funciona offline e recebe notificações. Um código só e nenhuma taxa de loja.
- **Frontend**: React + TypeScript + Vite, Tailwind com os tokens fixos, Zustand + Immer para o estado e TipTap nas notas.
- **Dados (hoje)**: tudo no aparelho, no IndexedDB. Todo registro tem `id`, `createdAt`, `updatedAt` e `deletedAt` (exclusão lógica), já no formato de sincronização.
- **Dados (Fase 2)**: Supabase (PostgreSQL + Auth + regras por usuário (RLS) + funções agendadas). Sincronização "último a gravar vence" por registro, com IDs determinísticos para registros diários e XP, o que evita duplicar XP entre aparelhos.
- **Lembretes (Fase 2)**: Web Push disparado pelo servidor (pg_cron + Edge Function). No iPhone, só com o app instalado na tela inicial (iOS 16.4+). Detalhes em `supabase/functions/README.md`.

## Regras do jogo

- **XP por tarefa**: 4 + 1 a cada 6 min (teto de 2 h) × dificuldade (leve 0,75, normal 1, difícil 1,5). Exemplo: 1 h normal = 14 XP; 2 h difícil = 36 XP.
- **Status**: feita (100%), parcial (50%), pulada com motivo (0 XP, sem quebrar a sequência).
- **Dia perfeito**: todas as tarefas do dia, com no mínimo 3: +15 XP e +5 Âmbar.
- **Níveis**: XP acumulado para o nível N = 60 × (N − 1)^1,78. Com ~100 XP/dia: nível 2 no 1º dia, 5 na 1ª semana, 10 em ~1 mês e 50 em ~2 anos.
- **Âmbar**: 1 a cada 3 XP + 50 por nível alcançado.
- **Sequência**: dias seguidos com pelo menos 70% da rotina; dias sem tarefas não quebram.
- **Escudos**: custam 100 Âmbar e dá para guardar no máximo 2. Um dia abaixo de 70% gasta um escudo só se houver sequência em andamento, e o dia protegido fica neutro (não soma nem quebra). Uma falha de vários dias seguidos só é coberta se houver escudo para todos; se não houver, a sequência quebra e os escudos ficam guardados. O uso não é gravado: é calculado a partir das compras (no extrato) e dos registros, então marcar ontem depois devolve o escudo.
- **Loja**: 14 itens em 4 grupos (chapéus, acessórios, companheiros e cenários), de 120 a 900 Âmbar, alguns liberados pelo nível. Cada item é comprado uma vez (ID determinístico no extrato) e pode ser usado ou tirado à vontade.
- **Recompensas pessoais**: a pessoa cria as suas (ex.: 1 episódio de série = 80 Âmbar), de 10 a 5.000 Âmbar, e resgata quantas vezes quiser. Cada resgate é uma linha no extrato.
- **Conquistas**: 28 medalhas (bronze, prata e ouro) em 5 grupos: constância, tarefas, agenda, horas dedicadas e jornada. São calculadas a partir dos dados, nunca se perdem e rendem Âmbar uma vez só (ID determinístico, vale entre aparelhos).
- **Estatísticas**: semana ou mês com XP por dia, quanto da rotina foi feito em cada dia, tempo por categoria e evolução do XP nas últimas 12 semanas, com tabela para leitor de tela.
- **Agenda**: XP pela prioridade (10/20/35/50) × tipo (prova e projeto 1,5; entrega 1; compromisso e lembrete 0,5), com teto de 150 XP por dia. Etapas: 3 XP cada. Chefão derrotado no prazo: +20 XP e +20 Âmbar.
- **Lembretes**: o app monta os avisos dos próximos 7 dias (no máximo 300) e manda para o servidor sempre que a rotina, a agenda ou os horários mudam. Antes de cada tarefa: 0 a 30 min antes (padrão 10), com nome, horário e XP; tarefas já marcadas não avisam. Agenda: só itens com horário; o tipo "lembrete" avisa na hora, os outros usam a mesma antecedência das tarefas. Resumo do dia (padrão 07:30): quantas tarefas, a próxima, a agenda de hoje e as provas, entregas e projetos de amanhã; não chega em dia vazio. Aviso da sequência (padrão 21:00): só chega se ainda der para chegar aos 70% e o dia estiver abaixo disso; com escudo guardado, o texto avisa que ele segura a sequência. Aviso atrasado mais de 10 min é descartado.
- **Missões do dia**: 3 por dia, sorteadas (com a data como semente) entre as que fazem sentido naquele dia: rotina (marcar N tarefas, 70% ou dia perfeito), tarefa difícil, tempo numa categoria, hábitos, agenda, etapas e foco. A primeira é de rotina, quando há rotina, e as outras preferem áreas diferentes. Cada uma rende 10 a 30 Âmbar, sem XP; as 3 cumpridas dão +20 Âmbar e +10 XP. O sorteio fica gravado no dia (sincroniza), e a recompensa entra no extrato com ID determinístico; se o progresso cair (ex.: desmarcar uma tarefa), o Âmbar da missão sai. Valem hoje e ontem, como as tarefas.
- **Hábitos**: sem horário, com meta de vezes por dia (1 a 20), dias da semana e categoria. Cumprir dá 5 XP, com teto de 25 XP por dia somando todos. A sequência de cada hábito só conta os dias em que ele vale, e hoje ainda não cumprido não quebra. Como as tarefas, só hoje e ontem podem ser marcados.
- **Modo foco**: ciclos de 15, 25, 45 ou 50 min com pausas de 5, 10 ou 15 min, até 8 ciclos. O cronômetro guarda só horários, então continua certo com a tela apagada e alcança o que passou ao voltar. Cada ciclo completo de 15 min ou mais rende +5 Âmbar (até 4 por dia). Terminar antes guarda os minutos já focados. O cronômetro fica no aparelho; as sessões concluídas sincronizam.
- **Mascote**: Tâmara, um feneco de lenço verde (diferente do feneco da loja). O humor e a frase saem do estado do dia, em ordem: dia perfeito, noite com a sequência em risco, missões cumpridas, tarefa de agora (sugere o foco), madrugada, sem rotina hoje, bom dia, sequência garantida e próxima tarefa.
- **Mapa da jornada**: 10 marcos nos níveis 1, 3, 5, 10, 15, 20, 25, 30, 40 e 50. A posição entre dois marcos segue o nível e o XP dentro dele. É só visual: não dá XP nem Âmbar.
- **Calendário e .ics**: a agenda tem a vista do mês (semanas inteiras, começando no dia escolhido nas configurações). A exportação gera o arquivo no aparelho: itens com data (dia todo ou com horário; 1 h de duração, 30 min no lembrete) e as tarefas da rotina como eventos semanais, com fim quando a versão da tarefa termina. Os horários vão sem fuso, como aparecem no app. É uma cópia: mudanças depois não aparecem no outro calendário.
- **Integridade**: um registro por tarefa por dia (ID determinístico), extrato de XP como fonte única, nada de marcar o futuro.

## Rotina versionada

Editar uma tarefa que já tem histórico encerra a versão antiga ontem (`validTo`) e cria uma nova a partir de hoje com o mesmo `seriesId`. Os registros diários guardam uma cópia (nome, cor, duração) da tarefa no momento em que foi marcada. Assim, mudar a rotina nunca reescreve as semanas anteriores.

## Fases

| Fase | Entrega | Situação |
|---|---|---|
| 0. Fundação | Estrutura, identidade visual, logo, PWA, CI e publicação | ✅ |
| 1. MVP local | Personagem, rotina (montar e semana), Hoje, XP, níveis, Âmbar, agenda com prioridade e chefões, notas, backup | ✅ |
| 2. Nuvem | 2.1 Contas e sincronização ✅ · 2.2 e-mails próprios em português via Resend ✅, política de privacidade e excluir conta ✅, login com Google ✅ · 2.3 lembretes push ✅ · 2.4 escudos de sequência, conquistas, loja (itens e recompensas pessoais) e estatísticas ✅ | ✅ |
| 3. Jornada | Mascote, mapa da jornada, missões diárias, modo foco, hábitos sem horário, calendário do mês, exportar .ics | ✅ |
| Página inicial | Apresentação com demonstração interativa para quem chega pela primeira vez, prévia de links e arquivos para buscadores | ✅ |
| 4. Social | Amigos por código ou link, ranking semanal por constância (% da rotina, desempate por dias de 70% e sequência), desafios em grupo com recompensa, tudo opcional e só entre amigos aceitos | ✅ |
| Revisão geral | Salvamento por item e abas em dia entre si, restaurar e apagar com vários aparelhos, tela de erro e relatório de erros, aviso de versão nova, faxina do banco, cota por conta, função de lembretes com tempo limite, bloquear no social, pulada vale meio no ranking, trocar senha e e-mail, termos de uso, telas carregadas sob demanda e Dependabot | ✅ |
| Revisão de segurança | Varredura de segredos no histórico, alerta do minimatch resolvido, CSP no site, proteção contra quadros, notificação só abre telas do Duna, nomes sem caracteres invisíveis, limites de pedidos e convites recebidos, espaço próprio para contas novas e fontes guardadas para o modo offline | ✅ |
| Futuro | Google Agenda, assistente de IA para montar a rotina, lojas de app | |

## Riscos acompanhados

- **Fuso e virada do dia**: o dia lógico respeita a hora de virada (padrão 03:00).
- **Tarefas que passam da meia-noite**: aparecem como continuação no dia seguinte.
- **Editar a rotina**: versionamento + cópia nos registros.
- **XP duplicado ou trapaça**: ID determinístico, teto por duração, teto diário na agenda, nada no futuro. Na Fase 2 o servidor revalida.
- **Abandono por culpa**: sem perda de XP, 70% já conta e há "pulei com motivo".
- **Notas perdidas**: salvamento automático (500 ms), salvamento ao sair da aba e lixeira de 30 dias.
- **Arrastar no celular**: toque longo para arrastar e formulário como alternativa.
- **LGPD**: política de privacidade em `/privacidade/`, backup para exportar e "Excluir minha conta" no app.
- **Privacidade no social**: só existe para quem ativa. As tabelas não têm acesso direto pela API; tudo passa por funções que devolvem só o que é da pessoa, dos amigos aceitos e dos desafios em que ela está. Os amigos veem números do dia (nunca nomes de tarefas). Sair do social, apagar os dados da nuvem ou excluir a conta apaga tudo do social.
- **Ranking justo**: compara a porcentagem da rotina, não o volume, então rotina grande não vence sozinha. Hoje só conta o que já começou, para ninguém cair no ranking de manhã. Pulada com motivo vale meio, como a parcial: pular tudo não deixa ninguém no topo.
- **Abuso no social**: dá para bloquear. A pessoa bloqueada não acha mais o seu código, não manda pedidos e some dos desafios em comum.
- **Várias abas e vários aparelhos**: cada item é salvo separado e as abas avisam umas às outras; restaurar um backup ou apagar tudo com a conta conectada vale nos outros aparelhos (a nuvem guarda a hora do apagão, e cada aparelho esquece o que é de antes).
- **Banco cheio ou lento**: faxina diária, cota de 30 MB por conta e trava do banco em 450 MB. O painel (`privado.painel()`) mostra o tamanho e as contas maiores.
- **Erros no aparelho de alguém**: tela de erro com backup e relatório curto no banco (sem dados da pessoa), guardado por 30 dias.
- **Dados sem conta no iPhone**: o Safari apaga sites parados por 7 dias; o aviso da conta explica e volta a cada 7 dias.
