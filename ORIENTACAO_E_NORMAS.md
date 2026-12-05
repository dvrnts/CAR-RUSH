# CARRUSH — orientação e normas do projeto

## 1. Propósito

Este documento define a direção, o escopo inicial e as regras de desenvolvimento do CARRUSH, um jogo de corrida arcade 3D para navegador. A referência inicial é o plano fornecido para o projeto; decisões podem ser revistas quando um protótipo mostrar uma necessidade concreta.

**Princípio de trabalho:** primeiro entregar uma corrida simples que funciona; depois melhorar apresentação e conteúdo. Desenvolver e validar uma parte pequena de cada vez.

## 2. Visão e público de execução

O objetivo de longo prazo é jogar em um computador ligado a uma TV, com até dois celulares como controles na mesma rede Wi-Fi. O jogo deve poder iniciar sem depender de serviços na internet. Os modos previstos são corrida contra CPU, dois jogadores com CPU e duelo entre dois jogadores.

Compatibilidade com qualquer TV, celular ou navegador não é garantida de início. A versão inicial será validada em um computador e navegador definidos durante o desenvolvimento; outros aparelhos entram na matriz de testes depois.

**Controle principal pretendido: o celular.** O teclado é a entrada provisória de desenvolvimento e continua como alternativa. Por isso, tudo o que o jogador faz deve existir como comando abstrato: na corrida, dirigir, acelerar, frear, derrapar e pausar; nos menus, subir, descer, confirmar e voltar. Teclado, toque e, mais tarde, mensagens vindas do celular alimentam a mesma interface de comandos. A tela do computador ou da TV (Display) mostra o jogo e o menu; o celular conduz os dois.

## 3. Viabilidade e decisões recomendadas

| Recurso | Viabilidade | Orientação |
|---|---|---|
| Jogo 3D no navegador com Three.js | Alta | Adequado ao protótipo e à distribuição local. Manter geometria e efeitos simples até medir desempenho. |
| Direção arcade e teclado | Alta | Começar com controles de teclado e física simples; ajustar a sensação com testes frequentes. |
| Pista única, voltas e chegada | Alta | Usar um percurso curto e verificável. Definir limites, checkpoints e regra de contagem antes de criar conteúdo adicional. |
| CPU seguindo percurso | Média/alta | Começar com pontos de rota, velocidade por trecho e recuperação ao sair da pista. Ultrapassagem estratégica é melhoria posterior. |
| Dois jogadores em tela dividida | Média | Uma simulação compartilhada é uma boa escolha. Cada câmera renderiza sua área; validar desempenho em tela dividida antes de adicionar efeitos caros. |
| Celulares como controles via Wi-Fi local | Média | Um servidor local pode servir o jogo e encaminhar entradas. Planejar pareamento, reconexão, atraso e identificação dos jogadores. |
| Giroscópio no navegador | Média | Depende do aparelho, navegador, gesto de autorização e contexto seguro. Oferecer calibração e alternativa por botões/toque. |
| Rapier para física | Viável, com custo de integração | Integrar somente quando o protótipo precisar de colisões físicas melhores. Não misturar atualizações de física e renderização sem uma regra de tempo definida. |
| Três modos de jogo | Alta após as bases | Tratar os modos como configurações de participantes e regras sobre uma corrida comum, evitando duplicar a simulação. |
| Execução em TV | Depende do aparelho | A TV pode ter navegador limitado e desempenho menor. Usar o computador como máquina do jogo e a TV como tela, se necessário. |

### Ajustes importantes ao plano inicial

1. O primeiro protótipo deve provar pista, kart, direção, câmera e reinício. Tela inicial completa, IA sofisticada, pareamento por QR e giroscópio não fazem parte desse marco.
2. Implementar e validar a corrida de um jogador, voltas e chegada antes da IA. Depois validar o controle de um segundo kart no teclado; só então investir em tela dividida.
3. Criar uma CPU simples que segue pontos de rota antes de tentar ultrapassagens. Ultrapassagem é comportamento de maior complexidade e não é requisito para demonstrar a corrida.
4. Testar o pareamento local sem sensores antes de adicionar giroscópio. Sensor, conexão e jogabilidade devem ser depurados separadamente.
5. Wi-Fi local não significa necessariamente ausência de configuração de segurança. Sensores de movimento em navegadores normalmente exigem contexto seguro e, em muitos casos, autorização explícita do usuário. Em outro aparelho, `localhost` aponta para o próprio celular; portanto, servir a página por um endereço da rede pode exigir HTTPS com certificado aceito pelo navegador. Isso precisa ser verificado nos aparelhos escolhidos, e não presumido.
6. O Socket.IO pode funcionar dentro da rede local sem internet, desde que o computador hospede o servidor e os dispositivos consigam alcançá-lo pela rede. QR code é conveniência de acesso, não requisito técnico inicial.

## 4. Escopo por versões

### Protótipo 0.1 — prova de direção

- Aplicação abre no navegador no ambiente de desenvolvimento.
- Cenário de pista provisório e um kart visível.
- Teclado controla aceleração, freio e direção.
- Câmera acompanha o kart.
- Há uma forma clara de reiniciar após sair do percurso ou travar.

**Concluído quando:** é possível dirigir por um percurso simples e reiniciar sem recarregar a página. O marco não exige menu, arte final, CPU, telefone ou tela dividida.

### Versão jogável básica

- Uma pista, largada, voltas, chegada e resultado.
- Física arcade ajustável e recuperação do kart.
- CPU básica seguindo o percurso.
- Partida do começo ao fim com teclado.

### Multiplayer local e modos

- Segundo kart controlável e colisões entre participantes.
- Câmeras divididas e interface legível em cada área.
- Modo duelo e modo com CPU; modo solo contra CPU.
- Reinício e retorno ao menu sem estado antigo da corrida.

### Controles móveis e acabamento

- Servidor e sala local, pareamento simples e atribuição P1/P2.
- Controles de toque como entrada mínima; giroscópio opcional com permissão, calibração e alternativa.
- Testes nos celulares e tela de destino selecionados.
- Otimização com base em medições; apresentação e conteúdo adicionais depois.

### Roteiro de ciclos (ordem de prioridade)

**Meta imediata acordada:** um jogo funcional, com pelo menos um modo completo e conectividade com o celular. Os ciclos seguem esta ordem, um por vez; a apresentação (animação, cenário) entra depois do que torna o jogo jogável.

1. Fundo vivo do menu (modo vitrine com rivais correndo e câmera orbital), voo da câmera até a largada e transições entre telas, pausa e HUD — **implementado; menu, largada, pausa e retorno ao menu conferidos no navegador; movimento reduzido ainda pendente**.
2. Modo solo completo: contagem regressiva 3‑2‑1‑GO com controles travados, cronômetro e tela de resultado (posição, tempo, correr de novo, menu) — **implementado; build e smoke test de inicialização, contagem, aceleração após a largada, reinício, pausa e retorno ao menu passaram; completar três voltas e validar a tela de resultado ainda está pendente**.
3. Conexão com o celular: servidor local que entrega o jogo, sala com código de pareamento, página de controle com toque (direção, acelerar, frear, derrapar), comandos validados e reconexão — **fases 1 a 4 implementadas em código: pareamento, interface, controles de corrida e navegação por teclado/celular no menu, pausa e resultado. A build passa; falta validar o fluxo completo e a orientação em aparelhos reais.**
4. Menu operado por comandos abstratos (teclado e celular), foco visível e legibilidade para TV — **implementado em código na fase 4 do [plano do controle](./PLANO_CONTROLE_CELULAR.md); falta validar o fluxo completo em aparelhos reais**.
5. Multiplayer local: segundo kart (celular P2), colisões entre jogadores e tela dividida; modos P1 + P2 + CPU e duelo — pendente.
6. Polimento: animação do kart (rodas, inclinação, campo de visão por velocidade), partículas, meios-fios, linha de largada, céu, minimapa e destaque de posição/volta — pendente.

Itens, garagem, personagens selecionáveis, skins, desbloqueios, várias pistas e jogo pela internet ficam fora do escopo inicial. Só entram após a corrida básica estar estável e por decisão explícita de escopo.

## 5. Arquitetura e responsabilidades

Manter uma única simulação da corrida para todos os karts. A renderização pode usar uma ou duas câmeras sem duplicar física ou regras da partida.

- **Cliente do jogo:** cena Three.js, entrada local, estado de corrida, câmeras, interface e apresentação dos karts.
- **Simulação:** movimento, colisões, voltas, posição na corrida e regras comuns. Usar passo de atualização controlado para que a física não dependa diretamente da taxa de quadros.
- **CPU:** escolhe comandos de direção e velocidade a partir do percurso; não deve implementar uma segunda física própria.
- **Servidor local:** entrega a aplicação e encaminha mensagens dos celulares, salas e atribuição de controle. Não enviar código executável do cliente como entrada; aceitar apenas comandos de controle esperados e validados.
- **Celular:** interface de controle, estado de conexão, calibração e envio de entradas. O celular não executa uma simulação separada da corrida.
- **Modos:** configuram participantes, CPU e apresentação de câmera sobre o mesmo fluxo de corrida.

### Tecnologias propostas

Three.js, JavaScript, Vite e Node.js formam uma base coerente para o protótipo. Para o controle por celular foi adotado WebSocket nativo, sem Socket.IO (decisão D4 do plano do controle); a troca por uma biblioteca continua possível. Rapier é opcional no começo: adotar quando colisões e resposta física justificarem a dependência. Antes disso, movimento arcade simples pode reduzir o trabalho de integração. Registrar a decisão quando houver evidência do protótipo.

## 6. Organização do código

Separar por responsabilidade e manter cada módulo pequeno. A estrutura abaixo é uma referência, não uma exigência de criar todos os diretórios antecipadamente:

```text
client/src/
  game/       ciclo principal, cena, câmeras e renderização
  kart/       estado, movimento e controles do kart
  track/      percurso, limites, checkpoints e voltas
  ai/         escolha de comandos para CPU
  modes/      configuração e regras dos modos
  ui/         menus e interface da corrida
  input/      teclado e entradas remotas
server/
  server.js   servidor local e transporte de controles
  rooms.js    salas e atribuição de participantes, se necessário
```

Criar apenas os arquivos necessários à etapa em andamento. Não concentrar todo o jogo em um arquivo grande, nem criar módulos vazios só para antecipar etapas.

## 7. Normas de implementação

1. **Uma mudança por ciclo:** escolher uma funcionalidade pequena, implementá-la, executá-la e observar o resultado antes de iniciar a próxima.
2. **Mudança delimitada:** antes de editar, declarar o comportamento esperado e os arquivos que provavelmente serão afetados. Evitar reescrever partes não relacionadas.
3. **Código legível:** nomes claros, funções focadas e comentários para decisões não óbvias. Evitar abstrações e dependências sem necessidade demonstrada.
4. **Configuração reproduzível:** registrar comandos de instalação e execução no README quando ele for criado; declarar dependências no manifesto do projeto e não depender de instalações globais não documentadas.
5. **Entradas explícitas:** normalizar controles em comandos comuns (direção, aceleração, freio). Teclado, toque e giroscópio devem alimentar essa interface comum. O mesmo vale para a navegação dos menus (subir, descer, confirmar, voltar), para que o celular possa operá-los sem tratamento especial.
6. **Tempo da simulação:** limitar o efeito de pausas longas no navegador; separar atualização da física da renderização quando necessário. Evitar que velocidade do kart dependa apenas dos quadros por segundo.
7. **Rede resiliente:** definir mensagens pequenas e tipadas, limitar valores de entrada, mostrar conexão e permitir reconectar ou reassumir um lugar. Não confiar em mensagens arbitrárias recebidas do dispositivo.
8. **Permissões e alternativas:** explicar a calibração e a permissão do sensor na interface. Se sensor ou HTTPS não estiverem disponíveis, permitir dirigir por toque/teclado.
9. **Desempenho medido:** primeiro garantir jogabilidade. Medir quadros por segundo e latência nos dispositivos-alvo antes de otimizações prematuras.
10. **Documentação viva:** manter este documento e o README alinhados com o que realmente funciona. Marcar itens como concluídos apenas depois de experimentar o fluxo correspondente.

### Normas de interface e animação

Valem para menus, HUD e câmera. Foram definidas com a tela de destino (TV) e o celular como controle em mente.

1. **Legível a distância:** texto secundário com pelo menos 14 px e informações essenciais (volta, posição, velocidade) maiores. Validar a leitura a cerca de 3 metros antes de dar uma tela por pronta.
2. **Sem internet:** fontes, ícones e imagens ficam no pacote do projeto. Não usar CDN de fontes nem de scripts.
3. **Animação barata:** animar apenas `transform` e `opacity`. Entradas em CSS com `:not([hidden])`; saídas por classe e temporizador curto. Em elementos que também usam `transform` no `:hover`, usar `animation-fill-mode: backwards`, nunca `forwards`.
4. **Movimento reduzido:** toda animação nova respeita `prefers-reduced-motion`, inclusive a câmera e a vitrine do menu.
5. **Transições canceláveis:** voltar ao menu ou reiniciar limpa temporizadores e classes de transição; nenhuma animação pode deixar o estado antigo da corrida na tela.
6. **Vitrine sem física própria:** o fundo animado do menu usa a mesma simulação e a mesma CPU da corrida; se o desempenho cair, a vitrine pode ser desligada sem afetar a corrida.
7. **HUD econômico:** atualizar o DOM só quando o valor mudar. Não usar `aria-live` no contêiner do HUD (a velocidade seria narrada sem parar); reservar para mensagens pontuais.
8. **Foco e teclado visíveis:** todo controle interativo precisa de `:focus-visible` claro e de um caminho por comandos de navegação, não só por mouse.

## 8. Ciclo de desenvolvimento assistido por IA

Para cada tarefa:

1. Descrever um resultado observável e pequeno.
2. Conferir os arquivos e decisões existentes antes de propor alterações.
3. Implementar a menor mudança coerente com a arquitetura.
4. Executar a aplicação e verificar o comportamento no navegador ou dispositivo relevante.
5. Corrigir problemas encontrados antes de empilhar outra funcionalidade.
6. Registrar o que foi alterado, como iniciar e o que ainda falta.

Não pedir a geração do jogo completo em um único prompt. Ao solicitar código à IA, incluir a etapa atual, arquivos relevantes, comportamento esperado e limites da alteração. Revisar o código gerado e mensagens de erro; geração automática não substitui execução e observação.

## 9. Critérios para considerar uma etapa pronta

- A aplicação inicia no ambiente documentado.
- O caminho principal da etapa pode ser demonstrado sem erro conhecido que impeça seu uso.
- Controles, estado de corrida e recuperação se comportam como descritos.
- A etapa não quebra o fluxo já validado anteriormente.
- Problemas restantes e limitações de dispositivo estão registrados.

Verificações apropriadas incluem uma partida manual, casos de borda específicos (por exemplo, sair da pista, completar a última volta, desconectar um celular) e medição de desempenho nos aparelhos-alvo. A profundidade aumenta conforme a funcionalidade; não é necessário criar uma infraestrutura de testes antes do primeiro protótipo.

## 10. Riscos e respostas

| Risco | Resposta prática |
|---|---|
| Escopo crescer antes de existir uma corrida | Preservar os marcos e adiar conteúdo cosmético e itens. O polimento de interface segue a ordem da seção 4, um item por ciclo, sem adiantar multiplayer ou celular. |
| Física ficar difícil de ajustar | Começar com parâmetros simples e observáveis; integrar Rapier apenas quando trouxer benefício claro. |
| Queda de desempenho com duas câmeras | Manter uma simulação; limitar resolução/efeitos e medir em tela dividida. |
| Animações e vitrine pesarem na TV ou no celular | Preferir `transform` e `opacity`, medir quadros por segundo e poder desligar a vitrine do menu. Respeitar `prefers-reduced-motion`. |
| Navegador bloquear sensor | Validar modelo de aparelho e permissões cedo; fornecer controles de toque e teclado. |
| Celular não alcançar o servidor | Confirmar que ambos estão na mesma rede, testar o endereço local e considerar isolamento de clientes/roteador e firewall. |
| Certificado HTTPS local causar atrito | Tratar como tarefa de integração própria e documentar o procedimento compatível com os aparelhos de teste. |
| IA gerar mudanças inconsistentes | Trabalhar em incrementos curtos, revisar diffs e preservar uma versão executável. |

## 11. Decisões abertas

Estas escolhas podem ser feitas quando forem necessárias ao próximo marco, sem bloquear a redação deste guia:

- Sistema operacional e navegador do computador de desenvolvimento.
- Computador e TV/navegador que serão usados para validar desempenho.
- Modelos de celulares e navegadores para testes de giroscópio.
- Se Rapier será necessário depois dos primeiros testes de movimento e colisão.
- Método de HTTPS local mais simples e confiável para os dispositivos escolhidos.
- Como o celular opera o menu do Display (mesmo canal dos controles, com comandos de navegação) e se ele também escolhe o modo de jogo.

## 12. Próximo passo

O projeto já tem uma aplicação Vite/Three.js com pista oval, kart com piloto provisório, câmera, HUD, lógica para três voltas com checkpoints, controles arcade com derrapagem e recuperação, e três rivais CPU que seguem a pista, freiam nas curvas e tentam trocar de faixa diante de tráfego. Há colisões arcade leves e a HUD mostra a posição do jogador. O menu agora tem fundo vivo: os rivais correm atrás dele, a câmera orbita a pista e, ao iniciar, voa até a perseguição; as telas, a pausa e o HUD entram com animação. A largada tem contagem 3‑2‑1‑GO e a chegada abre um resultado com posição e tempo. O vídeo de referência orienta o enquadramento de perseguição, a presença de rivais e a leitura da posição; os modelos e a pista continuam provisórios e próprios do CARRUSH.

O build de produção passou. O Vite emitiu um aviso de desempenho: o JavaScript final tem cerca de 500,44 kB minificado; não impede a compilação, mas deve ser reavaliado ao medir os aparelhos-alvo. No navegador, foram conferidos a abertura do menu, seleção de modo e função, largada com contagem, controles bloqueados durante a contagem, aceleração após a largada, reinício, pausa e retorno ao menu. Ainda falta concluir uma partida de três voltas e conferir posição, tempo, botão de nova corrida e retorno ao menu na tela de resultado; também falta testar o fluxo com movimento reduzido. O próximo ciclo planejado é a conexão com o celular (seção 4, item 3): servidor local, pareamento e controle por toque alimentando a mesma interface de comandos do teclado. A corrida ainda precisa de partidas manuais completas para validar checkpoints, classificação, recuperação, ultrapassagens e colisões.
