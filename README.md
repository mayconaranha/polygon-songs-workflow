# Polygon Songs — como eu faço os Reels

A Polygon Songs transforma trechos de música em cenas curtas de animação 3D low-poly. Cada plano mostra uma ação que a voz descreve. O vídeo sai em 9:16, com legendas em inglês e sem trilha de áudio. Na publicação, a faixa entra pelo Instagram.

## Exemplo editável

[Reel do Rick Ross](exemplos/rick-ross) com os modelos 3D em Three.js, os 16 planos animados e as instruções para trocar o protagonista e renderizar.

## Ferramentas e skills

| Ferramenta | Como entra no fluxo |
| --- | --- |
| OpenMausBot e Videomaker | O assistente organiza o briefing. O Videomaker trabalha nele com acesso aos arquivos do projeto, monta a animação e entrega o editável e o MP4. Dá para aplicar o mesmo fluxo manualmente ou com outro agente que rode comandos locais. |
| [HyperFrames](https://github.com/heygen-com/hyperframes) | Organiza as composições HTML, faz a prévia e renderiza a timeline em vídeo. Os dois projetos consultados fixam `hyperframes@0.9.94` no `package.json`. |
| [Three.js](https://threejs.org/docs/) e [GSAP](https://gsap.com/docs/v3/) | Three.js desenha personagens, objetos, luzes e câmeras em um canvas 3D. GSAP controla a animação e o tempo dos elementos na tela. |
| [Python](https://docs.python.org/3/) | Scripts locais ajudam a gerar e ajustar cenas e legendas, organizar os tempos do trecho e montar folhas de contato. |
| [FFmpeg e FFprobe](https://ffmpeg.org/documentation.html) | FFmpeg prepara o MP4 final sem áudio. FFprobe confere codec, resolução, fps, duração e faixas. |
| [LRCLIB](https://lrclib.net/) | Fonte de tempos aproximados por linha no Reel do Rick Ross. Os tempos de cada palavra foram estimados dentro das linhas. |

As skills são instruções de trabalho para o agente. No [repositório oficial do HyperFrames](https://github.com/heygen-com/hyperframes/tree/main/skills), comece pela [HyperFrames](https://github.com/heygen-com/hyperframes/tree/main/skills/hyperframes) para estruturar o vídeo, pela [HyperFrames CLI](https://github.com/heygen-com/hyperframes/tree/main/skills/hyperframes-cli) para conferir a timeline, gerar a prévia e renderizar, e pela [HyperFrames Registry](https://github.com/heygen-com/hyperframes/tree/main/skills/hyperframes-registry) quando precisar de um componente pronto, como um título ou uma transição. O fluxo local também usa uma skill de FFmpeg para orientar a exportação e a conferência do arquivo. A [documentação do FFmpeg](https://ffmpeg.org/documentation.html) cobre essas mesmas operações.

## Do trecho ao Reel

1. **Fixar o recorte.** Anote a versão da faixa, a primeira e a última fala do trecho e o ponto de entrada na música. Faça uma tabela com tempo na faixa, tempo no vídeo, ação e legenda. O tempo zero do vídeo corresponde ao ponto de entrada da música. Se uma intervenção ficar fora da legenda, mantenha a duração dela na timeline.
2. **Desenhar os planos.** Escolha uma ação e um objeto que o público consiga reconhecer de cara em cada plano. Defina figurino, enquadramento e movimento. Quando o personagem volta, parta do modelo da versão que foi publicada para preservar o rosto e as proporções.
3. **Montar e animar.** No projeto editável, use o `index.html` como composição principal, `assets/` para bibliotecas, fontes e elementos visuais e `compositions/` para composições como a de legendas. Mantenha a animação ligada ao tempo da timeline para que a prévia e o render mostrem a mesma pose no mesmo instante.
4. **Sincronizar a legenda.** Marque primeiro a entrada de cada fala e depois, se houver destaque por palavra, ajuste com a voz da mesma versão da faixa que vai entrar no Reel. Um LRC comum ajuda a localizar a linha. Trate o tempo por palavra como aproximado quando ele vier só de estimativa.
5. **Revisar no tamanho de celular.** Faça uma folha de contato com pelo menos um quadro por plano e veja a animação em movimento. Confira rosto, figurino, passagens de câmera, objetos cortados e leitura da legenda no celular. No Reel do Rick Ross, essa revisão levou a abrir alguns enquadramentos e melhorar a leitura da limusine.
6. **Renderizar e conferir.** Exporte em MP4, H.264, 1080 × 1920, 30 fps, `yuv420p`, sem faixa de áudio. Confira as propriedades e teste a reprodução do arquivo inteiro.
7. **Montar o rascunho no Instagram.** Suba o MP4, adicione a versão da música escolhida quando ela estiver disponível na biblioteca e alinhe pelo ponto de entrada. Confira a primeira, uma fala do meio e a última. Em *Devil in a New Dress*, a entrada de referência foi **4:02,19** na versão de álbum. O alinhamento por palavra foi estimado, então **4:02** é um ponto de partida para o rascunho.

## Como organizar os arquivos

```text
reels/
  01-nome-da-musica/
    producao/       # briefing, referências, editável e revisão
    publicacao/     # MP4 final e materiais usados no post
```

Com Node.js, npm, FFmpeg e FFprobe disponíveis, rode os comandos abaixo dentro de um projeto HyperFrames que já tenha os scripts definidos no `package.json`. Python entra quando o seu projeto usa scripts auxiliares. [Referência da CLI](https://github.com/heygen-com/hyperframes/blob/main/docs/developers/cli.mdx)

```bash
npm run dev
npm run check
npm run render -- --output render.mp4
ffmpeg -i render.mp4 -map 0:v:0 -c:v copy -an -movflags +faststart reel.mp4
ffprobe -v error -show_streams -show_format reel.mp4
ffmpeg -v error -i reel.mp4 -f null -
```

O comando que cria `reel.mp4` copia o vídeo já renderizado e remove o áudio. Confirme que o render original já tem o codec e as dimensões desejados. No FFprobe, confira se há uma faixa de vídeo H.264 a 1080 × 1920, 30 fps e zero faixas de áudio.

## Briefing pra copiar e adaptar

> Crie um Reel de [duração] a partir de [trecho e versão da faixa]. Use animação 3D low-poly e represente cada fala principal com uma ação legível. Use [personagem] e [referência de figurino]. Marque o tempo das falas e faça as legendas em [idioma]. Deixe [partes escolhidas] fora das legendas e das ações, mantendo o tempo do áudio de referência. Entregue o projeto editável, o MP4 vertical mudo em 1080 × 1920 a 30 fps, uma folha de contato e o ponto de entrada da faixa. Indique quais tempos foram conferidos e quais foram estimados.

Guia baseado nos projetos editáveis e nas revisões de *Roses* e *Devil in a New Dress*. Para experimentar o fluxo, use um trecho, um personagem e materiais que você possa usar no seu próprio projeto.
