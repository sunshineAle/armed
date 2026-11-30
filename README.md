# Airmed — versão de teste

Web app de teste do Airmed: remédios e rotinas com lembrete, num lugar só. Um projeto Alt Design Creative.

- **Padrão seguido:** acesso e backup seguem o Padrão Alt Design de acesso e backup (o mesmo do Dagda Capital), escrito no Cérebro Central em `05-recursos/padroes-alt-design/padrao-acesso-e-backup.md`. Antes de mexer na tela de acesso, leia o padrão.
- **Base:** Vue 3 + Vite.
- **Publicação:** a cada envio para a `main`, o GitHub testa, compila e publica no GitHub Pages (`.github/workflows/publicar.yml`). Precisa estar ligado em Settings → Pages → Source: **GitHub Actions**.
- **Dados:** só no navegador do aparelho (`localStorage`, chave `airmed-teste:v1`). Nada vai para servidor.
- **Não há dados fictícios no app.** Nos testes, os nomes de remédio são inventados. Nunca colocar nome, dose ou horário real aqui.

## Visual (versão de teste 0.9)

- **Bento Vivo** com as cores do Airmed: blocos de tamanhos diferentes, um bloco em degradê por tela, barra flutuante com o + no centro e janelas que sobem de baixo.
- **4 temas** (Ervas, Manto, Poço de Sláine e Flores), cada um claro e escuro, mais "Igual ao aparelho". As cores ficam em `src/estilo.css` (contraste conferido) e os nomes em `src/nucleo/temas.js`.
- **Roseta de 7** (`src/componentes/Roseta.vue`): ícone e gráfico da semana. Folha cheia = 80% ou mais feito, meia = algo feito, vazia = nada; tracejado só hoje. Contam remédios e rotinas de "lembrar e cobrar".

## Capa Android (APK de teste)

- **O que é:** o mesmo web app dentro de um app Android (Capacitor, pasta `android/`). Os lembretes ficam agendados no próprio Android (`src/nucleo/nativo.js`), então tocam com o app fechado e o celular bloqueado.
- **Como sai o APK:** a cada envio para a `main`, o GitHub testa, monta e publica o APK em **Releases** (`.github/workflows/apk.yml`). Instala direto no celular, sem Play Store.
- **Assinatura:** sempre a mesma chave, guardada só nos segredos do repositório (`AIRMED_CHAVE_B64`, `AIRMED_CHAVE_SENHA`). Nunca colocar a chave no repositório. Com a mesma chave, cada APK novo instala por cima do anterior sem perder os dados.
- **Diferenças da capa:** backup em arquivo vai pelo compartilhamento do Android; o Google Drive fica só no navegador (o Google não deixa entrar por dentro de app embutido).

## Rodar

```sh
npm ci
npm test          # motor de lembrete
npm run dev       # desenvolvimento
npm run build     # compila para dist/
npx cap sync android   # leva o build para a capa Android
```

## Como está organizado

| Pasta | O que tem |
|---|---|
| `src/nucleo/motor.js` | Motor de lembrete compartilhado (repetição, situação, semana, estoque, SOS) |
| `src/nucleo/dados.js` | Guarda os dados no aparelho; marcar, desfazer, adiar |
| `src/nucleo/nativo.js` | Capa Android: agenda os lembretes no Android, permissão de notificação e arquivos pelo compartilhamento |
| `src/nucleo/avisos.js` | Relógio, notificação discreta e abertura do alarme (vale enquanto a janela estiver aberta; reforço perto do fim) |
| `src/nucleo/som.js` | Som e vibração do alarme, feitos pelo navegador |
| `src/nucleo/acesso.js` | Acesso no aparelho, na lógica do Dagda Capital: apelido, senha ou PIN (só o hash fica guardado), chave mestra e chave de recuperação de 24 caracteres, espera depois de erros, bloqueio automático |
| `src/nucleo/backup.js` | Backup em arquivo, compactado e trancado pela chave mestra (AES-GCM 256). Abre com a senha de acesso da época ou com a chave de recuperação |
| `src/nucleo/nuvem/` | Google Drive: conexão (token só na memória), envio conferido, até 4 cópias e exclusão protegida |
| `src/telas/Acesso.vue` | Tela de acesso do padrão: primeira tela, cadastro, entrar (PIN na tela e biometria), esqueci a senha, código de recuperação, Entrar com Google, restaurar e começar do zero |
| `src/nucleo/backupRapido.js`, `src/janelas/BackupRapido.vue` | Lembrete com a confirmação curta "Fazer backup agora?" |
| `src/nucleo/instalacao.js`, `public/sw.js`, `public/manifest.webmanifest` | Instalação como app (convite ou passos por aparelho) e funcionamento sem internet |
| `src/telas/` | Hoje, Remédios, Rotinas, Ajustes, Entrada |
| `src/janelas/` | Janelas por cima: cadastros, detalhe, "+", alarme |

## Linha vermelha

O Airmed é organizador e lembrete. Nunca calcula, sugere nem bloqueia dose. SOS e janela só mostram o que a pessoa anotou.

## Limites desta versão

- O lembrete só toca com o app aberto no navegador. Alarme em tela cheia com o celular bloqueado: só na capa Android.
- Backup em arquivo e no Google Drive (área oculta do app, até 4 cópias conferidas). Pasta do PC, OneDrive e Dropbox ainda não entraram. Sem Google Agenda, só o tema Ervas.
- A conexão Google é, por enquanto, a mesma do Dagda Capital (`src/config.js`). O Airmed só mexe nos arquivos `airmed-backup-*.airmed`.
- Como no Dagda Capital, a senha protege a entrada do app e tranca os backups; os dados no navegador do aparelho não são criptografados.
- Entrada, janela do "+" e Ajustes são provisórios (telas ainda não desenhadas).
