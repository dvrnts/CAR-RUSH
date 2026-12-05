# CARRUSH

Protótipo de jogo de corrida arcade 3D para navegador.

## Requisitos

- Node.js 20.19+ ou 22.12+
- Navegador com WebGL

## Iniciar em desenvolvimento

```bash
npm install
npm run dev
```

Abra o endereço local indicado pelo Vite. Controles: **W** acelera, **S** freia, **A** vira à esquerda, **D** vira à direita; **Espaço** inicia a derrapagem e as setas também funcionam. **R** volta à largada. **Esc** ou **P** pausam.

## Controle por celular (fases 1 a 4)

O servidor local entra junto com o Vite; não há dependências extras.

1. (Opcional, necessário para os sensores nas próximas fases) `npm run cert` cria um certificado HTTPS local em `server/certs/` (precisa do OpenSSL; o Git for Windows traz um). Rode de novo se o IP do computador mudar.
2. `npm run dev`. O menu do jogo mostra um código de 2 dígitos e o endereço do controle.
3. No celular, no mesmo Wi-Fi, abra o endereço mostrado (`.../controller.html`), digite o código e toque em **Conectar**. Com certificado, o navegador avisa que ele não é confiável: aceite uma vez. O navegador tenta abrir em tela cheia e horizontal; se continuar vertical, gire o aparelho.
4. Se o celular não abrir o endereço, libere a porta no firewall do computador e confira se o Wi-Fi não isola os aparelhos.

Na tela conectada, use **◀/▶** para virar, segure **A** para derrapar, **2** para acelerar, **1** para frear e **Home** para pausar. Nos menus, o direcional navega, **A/2** confirmam, **1** volta e **Home** retorna ao menu principal. O teclado também navega com setas ou WASD, confirma com Enter/Espaço, volta com Escape e pausa com P. A interface, a condução e o fluxo pelos menus ainda precisam ser validados em aparelhos reais.

Testes automatizados do servidor e dos módulos de rede (Node 22 recomendado): `npm test`.

## Gerar a versão de produção

```bash
npm run build
npm run preview   # ou: npm run serve (servidor próprio, porta 4173)
```

## Estado atual

- Protótipo 0.1: pista oval provisória, kart provisório com piloto, câmera de perseguição e direção arcade pelo teclado.
- Três rivais CPU seguem a pista, ajustam velocidade nas curvas, tentam trocar de faixa para ultrapassar e aparecem na classificação. Há colisões arcade leves entre karts.
- Corrida básica: três voltas, três checkpoints por volta, linha de chegada e reinício da corrida.
- Física arcade provisória: aceleração, frenagem progressiva, derrapagem com Espaço, perda de aderência fora da pista e recuperação automática ao se afastar demais.
- Menu com fundo vivo: enquanto o menu está aberto, os rivais correm sozinhos e a câmera orbita a pista. Ao iniciar, a câmera voa até a perseguição. As telas do menu, a pausa e o HUD entram com animação; `prefers-reduced-motion` deixa a vitrine parada e quase elimina as animações.
- Fluxo do modo solo implementado: contagem 3‑2‑1‑GO, cronômetro, três voltas e tela de resultado com posição e tempo (correr de novo ou voltar ao menu). O build e o fluxo parcial foram conferidos; ainda falta validar uma corrida completa até o resultado.
- O celular pareia com um código de 2 dígitos, dirige a corrida e navega pelos menus, pausa e resultados. Teclado e celular compartilham os comandos de navegação. As fases de sensores, multiplayer e validação em aparelhos reais ainda estão pendentes. A CPU e as colisões precisam de mais ajustes durante corridas completas.
- A cena usa formas provisórias; a física é implementada no cliente e ainda não usa Rapier.

Consulte [ORIENTACAO_E_NORMAS.md](./ORIENTACAO_E_NORMAS.md) para escopo, decisões e próximos marcos.
