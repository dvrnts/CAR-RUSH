# CARRUSH — Plano do controle por celular

Documento vivo de planejamento e implementação. Ele detalha os ciclos 3 (conexão com o celular) e 4 (menu por comandos abstratos) do roteiro de `ORIENTACAO_E_NORMAS.md`, e acrescenta o controle por sensores. Segue as mesmas normas: uma mudança por ciclo, validar no aparelho antes de avançar, documentação viva.

## 1. O que se quer

1. Ao escolher **"Usar como Controle"**, abre um menu curto em **tela vertical** pedindo o **código de pareamento de 2 dígitos**.
2. Ao conectar, a tela do celular passa para **horizontal** e mostra a **interface do controle**.
3. A interface tem visual **simples, inspirado no controle de Wii** (imagem de referência enviada).
4. O controle **dirige o carro** e também **navega pelos menus** do Display (hoje só dirige).
5. Opcionalmente, **os sensores do celular controlam a direção** (inclinar o celular como um volante).

## 2. Estado verificado do código antes da Fase 1 (leitura do zip `CAR-RUSH-main`)

Verificado apenas por leitura; o app não foi executado nesta análise.

| Ponto | Situação | Consequência para o plano |
|---|---|---|
| Entradas | `src/input/keyboard.js` devolve `{ throttle, steer, drift, reset, pause }`. `Game.js` cria o teclado internamente (`createKeyboardInput()`). | Falta um ponto onde outras fontes de entrada possam se somar ao teclado. |
| Direção | `updateKart.js` usa `controls.steer` de forma contínua (multiplicação), e `throttle` por sinal. | A inclinação do celular (valor de −1 a 1) funciona **sem mexer na física**; talvez só ajuste fino. |
| Pausa e reinício | `Game.js` trata `pause` e `reset` como "tecla segurada" com detecção de borda (`pauseWasDown`, `resetWasDown`). | O celular pode mandar esses botões como estado segurado e reaproveitar a mesma lógica. |
| Menus | São botões DOM com `click` em `main.js`. Não há navegação por teclado nem por comandos. | O ciclo 4 precisa de um módulo de navegação (subir, descer, confirmar, voltar) e foco visível. |
| Menu "Usar como Controle" | `index.html` já tem a seção `#controller-step` com uma prévia de direcional e o texto "o pareamento entra na próxima etapa". | Ponto de encaixe natural; o texto e a prévia serão substituídos. |
| Servidor | Só existe o Vite (`npm run dev`). Não há `server/`, Socket.IO nem HTTPS. | Todo o lado de rede é novo. |
| Modos | `duo-cpu` e `duel` mostram "em preparação"; só o solo inicia. | O pareamento deste plano atende o P1 do modo solo. P2 vem no ciclo 5. |

> **Atenção (divergência):** o README e o código do zip dizem que **ainda não há controle por celular**. O pedido menciona que a função já funciona. Ou o código funcional ainda não está no ramo `main`, ou o zip é de um estado anterior. Ver **Fase 0**.

## 3. Decisões propostas

Todas podem ser mudadas; estão aqui para o plano ficar concreto.

**D1. Código de 2 dígitos.** Faixa `00`–`99`, gerado pelo Display ao abrir e mostrado no menu. São só 100 combinações, o que é aceitável em Wi-Fi doméstico se houver proteções:
- o código só é aceito enquanto a sala aguarda um controle livre;
- 5 tentativas erradas por aparelho bloqueiam por 30 s;
- um código novo a cada início do servidor e a cada nova sessão;
- códigos únicos entre salas ativas.

**D2. Quem mostra o código.** O Display mostra o código e o endereço do controle (ex.: `https://192.168.0.10:5173/controller.html`) de forma permanente no menu principal. Assim, o celular pareado já pode operar o menu desde o início (D6). Sem QR code nesta etapa, como decidido nas normas.

**D3. Página do controle separada.** O controle é uma entrada própria (`controller.html` + `src/controller/`), sem Three.js, para ser leve no celular. O botão "Usar como Controle" do menu principal leva a ela. Assim, abrir o endereço direto ou tocar na opção dão o mesmo resultado.

**D4. Servidor e protocolo (revisada na Fase 1).** Servidor Node que serve o jogo e a página do controle na mesma origem, com **WebSocket nativo e sem dependências novas**, em vez do Socket.IO previsto nas normas. Motivos: o controle só troca mensagens pequenas de texto; o navegador já traz `WebSocket`; o código fica testável offline e o pacote do celular não ganha uma biblioteca. A conexão automática, a reconexão e a validação foram escritas no projeto. Se um dia fizer falta (compressão, binário, muitos clientes), dá para trocar por `ws` ou Socket.IO sem mudar as mensagens da seção 5. Em desenvolvimento o mesmo servidor é um plugin do Vite (`npm run dev` sobe tudo); em produção, `npm run build && npm run serve`.

**D5. HTTPS local.** Sensores de movimento exigem contexto seguro quando a página é aberta por IP da rede. Proposta: certificado autoassinado gerado pelo próprio projeto; o celular mostra um aviso na primeira vez e o usuário aceita. Precisa ser testado nos aparelhos reais (risco R1).

**D6. Navegação de menus.** Um único módulo recebe comandos abstratos (`up`, `down`, `left`, `right`, `confirm`, `back`, `pause`) de teclado **e** celular. Depois de pareado, o celular navega o Display inteiro, inclusive escolher o modo.

**D7. Mapeamento dos botões (controle deitado, como o Wii Remote na horizontal).**

| Botão | Na corrida | Nos menus |
|---|---|---|
| Direcional (esquerda) | Direção, quando a inclinação está desligada | Navegar |
| **A** (grande) | Derrapar | Confirmar |
| **2** (direita) | Acelerar | Confirmar (alternativo) |
| **1** (direita) | Frear / ré | Voltar |
| **Home** | Pausar | Voltar ao menu principal |
| **+ / −** | Ajustar sensibilidade da inclinação | Trocar de aba, se houver |
| **Power** | Desconectar (com confirmação) | Desconectar |
| 4 LEDs | Mostram o número do jogador (P1 aceso); piscam enquanto reconecta | idem |

**D8. Inclinação.** Ligada por padrão se o aparelho conceder permissão; o direcional continua como alternativa e o jogador pode alternar durante o jogo. Reinício (`reset`) continua só no teclado até haver um botão apropriado.

## 4. Fluxos

### 4.1 Pareamento
```
Celular (vertical)                     Servidor                 Display
 abre controller.html                                            menu mostra "Código 42" + endereço
 digita 4 → 2  ──── hello{code:"42"} ──▶ valida, reserva P1 ───▶ "Controle conectado"
 toca [Conectar]  (gesto do usuário:
   tela cheia, travar horizontal,
   permissão do sensor, wake lock)
 ◀──── ok{player:1, session} ──────────
 tela vira horizontal → interface Wii
```
O toque em **Conectar** é o gesto de usuário que o navegador exige para pedir tela cheia, permissão de sensores (iOS) e evitar que a tela apague. Por isso o pedido de permissão fica nesse botão e não depois.

### 4.2 Virar a tela para horizontal
- **Android (Chrome):** tela cheia + `screen.orientation.lock('landscape')`.
- **iPhone (Safari):** não há travamento de orientação nem tela cheia para páginas. Mostrar o aviso "Gire o celular" e montar a interface quando a orientação mudar; se o bloqueio de rotação do iOS estiver ligado, pedir para desligá-lo.
- Em qualquer caso, a interface horizontal é construída com `@media (orientation: landscape)`, e a vertical só existe no pareamento.

### 4.3 Perda de conexão
- O celular guarda um token de sessão (`sessionStorage`) e tenta reconectar sozinho, retomando o lugar P1 sem digitar o código.
- Sem mensagens por mais de ~500 ms, o Display zera a entrada remota (kart solta o acelerador); desconexão durante a corrida pausa e mostra "Controle desconectado".
- Os LEDs do controle piscam durante a reconexão.

## 5. Protocolo de mensagens (rascunho)

Celular → servidor → Display. Todas validadas no servidor (tipo conhecido, números dentro da faixa, frequência limitada).

| Tipo | Campos | Observação |
|---|---|---|
| `hello` | `code` (2 dígitos) | Pedido de pareamento |
| `resume` | `session` | Reconexão |
| `input` | `throttle` (−1..1), `steer` (−1..1), `drift` (bool), `pause` (bool), `reset` (bool) | ~30–60 por segundo, só quando muda ou em batimento |
| `nav` | `cmd`: `up` \| `down` \| `left` \| `right` \| `confirm` \| `back` \| `pause` | Evento pontual (não é estado segurado) |
| `ping` | `t` | Medir latência e detectar queda |

Servidor/Display → celular: `ok`, `error` (código inválido, sala ocupada, bloqueado), `state` (`menu` \| `race`), para o celular escolher quais botões destacar e quando vibrar.

## 6. Mudanças de código previstas (por arquivo)

| Arquivo | Mudança |
|---|---|
| `server/` (novo: `server.js`, `rooms.js`, `control.js`, `ws.js`, `certs.js`, `makeCert.js`, `network.js`, `vitePlugin.js`) | Servidor, HTTPS, salas, códigos, limites, WebSocket, plugin do Vite — **feito na Fase 1** |
| `src/net/`, `src/ui/linkPanel.js`, `src/ui/link-panel.css` (novos) | Ligação do Display e painel do código — **feito na Fase 1** |
| `tests/` (novo) | Testes automatizados do servidor e dos módulos de rede — **feito na Fase 1** |
| `src/input/remote.js` (novo) | Recebe `input` do servidor e expõe o mesmo formato do teclado |
| `src/input/inputHub.js` (novo) | Combina teclado e remoto em um `read()` único. Regra proposta: soma limitada a −1..1 |
| `src/game/Game.js` | Trocar `createKeyboardInput()` por `createInputHub()` |
| `src/ui/menuNav.js` (novo) | Navegação de menus por comandos abstratos e foco visível |
| `src/main.js`, `index.html`, `src/style.css` | Mostrar código e endereço, ligar `menuNav`, substituir o texto de `#controller-step` |
| `controller.html`, `src/controller/*` (novos) | Pareamento vertical, interface Wii, sensores |
| `package.json`, `vite.config.js` | Scripts `serve`, `cert`, `test`; plugin e HTTPS opcional no Vite; `controller.html` como segunda página. **Nenhuma dependência nova** |
| `README.md`, `ORIENTACAO_E_NORMAS.md` | Atualizar conforme cada fase for validada |

## 7. Fases (um ciclo por vez)

Cada fase só termina depois de testada no aparelho, e não quebra a anterior.

**Fase 0 — Alinhar com o que já existe. (feita, com uma pendência)**
O único código disponível foi o zip do `main`, e ele **não** contém o controle por celular (sem servidor, sem Socket.IO; o README o descreve como "ainda não há"). Decisão tomada: seguir a partir desse `main`. A pendência é descobrir onde está a versão que já funciona. Se ela existir, as Fases 1 e 2 deverão ser comparadas com ela antes de mesclar (pode haver trabalho duplicado).
*Concluída quando:* este documento reflete o código real. ✔ (o estado do código está na seção 2)

**Fase 1 — Servidor local, sala e código de 2 dígitos. (implementada; falta validar no seu computador e no celular)**
Servidor, HTTPS, código mostrado no Display, página mínima no celular com um botão que envia `ping`.
*Concluída quando:* o celular pareia digitando 2 dígitos, o Display mostra "controle conectado", código errado é recusado e o bloqueio de tentativas funciona.

O que foi feito:
- Servidor com salas e códigos de 2 dígitos (`00`–`99`, únicos), sala de um único controle (P1), bloqueio de 30 s após 5 erros seguidos por aparelho.
- WebSocket em `/ws`, mesma origem da página (outras origens são recusadas com 403), limite de 4 KB por mensagem e 200 mensagens por segundo, batimento para detectar conexões mortas.
- `/api/info` com os endereços da máquina na rede, para o Display montar o endereço do controle.
- HTTPS opcional: `npm run cert` gera o certificado (precisa do OpenSSL; o Git for Windows traz um). Sem certificado, roda em HTTP e avisa que os sensores não funcionarão.
- Painel no canto do menu do Display com código, estado, endereço para o celular e contador de sinais.
- `controller.html`: pareamento vertical, mensagens de erro, contagem do bloqueio, tela conectada e botões básicos 1/2. (Fase 2 implementada; ver estado acima.)
- Reconexão automática do Display e do celular.

Verificações registradas anteriormente para a Fase 1:
- 34 testes automatizados passando (`npm test`): salas e códigos, bloqueio, protocolo, limites, origem, arquivos estáticos, HTTPS/WSS, e os módulos de rede do Display e do celular contra o servidor real.
- Página do controle e painel do Display exercitados em um Chromium de verdade (pareamento, erro, bloqueio, sala ocupada, sinal, desconexão, Display fechado), sem erros de console. O painel foi testado numa página auxiliar, não dentro do jogo completo.

O que **não** foi verificado e precisa do seu computador e do celular (checklist):
1. `npm run dev`: confirmar que o jogo abre e o painel aparece no menu com um código.
2. `npm run serve`: confirmar que o servidor de produção funciona.
3. `npm run cert` e abrir o jogo em HTTPS; aceitar o aviso do navegador no PC e no celular.
4. O celular (no mesmo Wi-Fi) abre o endereço mostrado no painel, pareia com o código e o Display mostra "Controle conectado (P1)" e dirige o kart pelos botões 1/2.
5. O firewall do Windows não bloqueia a porta (a primeira execução costuma perguntar).
6. A mensagem de pareamento aparece certa no seu celular e navegador (modelo e navegador); confirmar também a orientação horizontal no Android e no iPhone.

`npm run build` foi executado após implementar a Fase 2 e gerou as duas páginas (`index.html` e `controller.html`). A build ainda exibe o aviso existente de bundle principal acima de 500 kB.

**Fase 1 — Servidor local, sala e código de 2 dígitos.**
Servidor, HTTPS, código mostrado no Display, página mínima no celular com um botão que envia `ping`.
*Concluída quando:* o celular pareia digitando 2 dígitos, o Display mostra "controle conectado", código errado é recusado e o bloqueio de tentativas funciona.

**Fase 2 — Menu vertical de pareamento e virada para horizontal.**
Tela de pareamento (teclado numérico, erros claros), tela cheia/orientação, aviso "gire o celular", controle básico com botões 2 (acelerar) e 1 (frear).
*Concluída quando:* o carro dirige pelo celular com botões, e conectar leva à tela horizontal em Android e iPhone (com o aviso, se necessário).

**Estado da implementação (2026-12-04):** o código da Fase 2 foi implementado. A tela de pareamento continua vertical; ao tocar em Conectar, solicita tela cheia e bloqueio horizontal quando o navegador permite. Se permanecer vertical, mostra o aviso para girar. A tela conectada tem os botões 2 (acelerar) e 1 (frear), e o servidor envia os estados validados ao jogo. A entrada remota se soma à do teclado e volta ao neutro se deixar de receber sinais por 500 ms. **Ainda falta validar a orientação nos aparelhos Android/iPhone e dirigir uma corrida real pelo celular; a fase não está concluída até essa validação.**

**Fase 3 — Visual do controle de Wii.**
Interface completa em SVG/CSS (corpo branco arredondado, direcional, A, −/Home/+, 1, 2, LEDs, logo), tamanhos de toque confortáveis, vibração ao tocar onde houver suporte.
*Concluída quando:* todos os botões do mapeamento D7 funcionam e são legíveis no celular de teste.

**Estado da implementação (2026-12-04):** a interface horizontal inspirada no Wii Remote foi construída em CSS responsivo, com corpo em relevo, direcional, A, −/Home/+, 1/2, botão de energia, marca e quatro LEDs (P1 aceso). Esquerda/direita dirigem; A derrapa; Home pausa; 1 freia; 2 acelera; +/− ajustam a intensidade da direção; Energia pede confirmação antes de desconectar. A vibração é usada apenas quando o navegador oferece suporte. Ainda falta conferir tamanho, orientação, legibilidade e vibração em celular real. Cima/baixo do direcional aparecem sem ação nesta fase; navegação de menus é a Fase 4. Por isso, **a Fase 3 ainda aguarda validação em aparelho**.

**Fase 4 — Menus por comandos abstratos.**
`menuNav` com foco visível, teclado e celular alimentando o mesmo caminho; cobre menu principal, escolha de função, pausa e resultado.
*Concluída quando:* dá para ir do menu à corrida, pausar, reiniciar e voltar ao menu só com o celular (e também só com o teclado).

**Estado da implementação (2026-12-04):** implementado `menuNav` como caminho comum para teclado e controle. Setas/WASD movem o foco, Enter/Espaço confirmam e Escape volta; P pausa a corrida. O Display publica o estado (menu, corrida, pausa ou resultado) e retransmite os comandos de navegação do celular. No controle, direcional navega nos menus; A/2 confirmam; 1 volta; Home pausa na corrida e retorna ao menu nas outras telas. Falta percorrer o fluxo completo no computador e confirmar em um celular real; a fase segue aguardando validação prática.

**Fase 5 — Direção por sensores.**
Permissão (iOS), leitura da inclinação como volante considerando a orientação da tela, calibração do ponto neutro ao conectar e por botão, zona morta (~3°), ângulo de esterço máximo configurável (~35–40°), suavização, ajuste com +/−, alternância com o direcional.
*Concluída quando:* a direção por inclinação é controlável em uma volta completa, sem tremer parado, e o fallback por botões funciona se o sensor for negado ou indisponível.

**Fase 6 — Robustez e documentação.**
Reconexão, perda de Wi-Fi, celular bloqueando a tela, segundo aparelho tentando entrar, atualização do README e das normas.
*Concluída quando:* os casos de borda da seção 9 passam e a documentação bate com o que funciona.

## 8. Riscos

| # | Risco | Resposta |
|---|---|---|
| R1 | Certificado autoassinado causa aviso ou é recusado em algum navegador | Validar cedo, na Fase 1, nos aparelhos reais; documentar o procedimento |
| R2 | iPhone não trava a orientação nem abre tela cheia | Aviso "gire o celular" e layout por `orientation`; tratar como limitação documentada |
| R3 | Sensor negado, ausente ou com eixos diferentes entre aparelhos | Direcional como alternativa sempre disponível; calcular o ângulo pela gravidade projetada na tela, ajustando por `screen.orientation.angle` |
| R4 | Wi-Fi com isolamento de clientes ou firewall do computador bloqueando a porta | Documentar a verificação; mostrar o endereço usado |
| R5 | Código de 2 dígitos fácil de adivinhar | Proteções da D1 e alcance restrito à rede local |
| R6 | Latência perceptível | Medir com `ping`; enviar só quando muda; limitar a taxa |
| R7 | Tela do celular apagar durante a corrida | Wake Lock (também exige contexto seguro); aviso se indisponível |

## 9. Casos de borda a testar

- Código errado, código repetido por dois aparelhos, tentativas em excesso.
- Fechar a aba do celular durante a corrida e reabrir.
- Desligar o Wi-Fi do celular por alguns segundos.
- Girar o celular de volta para vertical durante a corrida.
- Negar a permissão do sensor; abrir em navegador sem sensor.
- Usar teclado e celular ao mesmo tempo (a regra do `inputHub` não pode travar a direção).
- Voltar ao menu e iniciar outra corrida sem estado antigo (norma de transições canceláveis).

## 10. Decisões que preciso de você (quando chegar a hora)

1. Fase 0: onde está o código do controle que já funciona?
2. O Display mostra o código sempre no menu principal (D2/D6) ou só depois de escolher a função?
3. Os botões da D7 estão bons, ou prefere outro mapeamento (por exemplo A para acelerar)?
4. Celular de teste (modelo e navegador) para a Fase 5.
