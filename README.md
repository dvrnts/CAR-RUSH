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

## Gerar a versão de produção

```bash
npm run build
npm run preview
```

## Estado atual

- Protótipo 0.1: pista oval provisória, kart provisório com piloto, câmera de perseguição e direção arcade pelo teclado.
- Três rivais CPU seguem a pista, ajustam velocidade nas curvas, tentam trocar de faixa para ultrapassar e aparecem na classificação. Há colisões arcade leves entre karts.
- Corrida básica: três voltas, três checkpoints por volta, linha de chegada e reinício da corrida.
- Física arcade provisória: aceleração, frenagem progressiva, derrapagem com Espaço, perda de aderência fora da pista e recuperação automática ao se afastar demais.
- Menu com fundo vivo: enquanto o menu está aberto, os rivais correm sozinhos e a câmera orbita a pista. Ao iniciar, a câmera voa até a perseguição. As telas do menu, a pausa e o HUD entram com animação; `prefers-reduced-motion` deixa a vitrine parada e quase elimina as animações.
- Fluxo do modo solo implementado: contagem 3‑2‑1‑GO, cronômetro, três voltas e tela de resultado com posição e tempo (correr de novo ou voltar ao menu). O build e o fluxo parcial foram conferidos; ainda falta validar uma corrida completa até o resultado.
- A intenção é usar o celular como controle; o teclado é a entrada provisória de desenvolvimento. Ainda não há multiplayer nem controle por celular. A CPU e as colisões precisam de mais ajustes durante corridas completas.
- A cena usa formas provisórias; a física é implementada no cliente e ainda não usa Rapier.

Consulte [ORIENTACAO_E_NORMAS.md](./ORIENTACAO_E_NORMAS.md) para escopo, decisões e próximos marcos.
