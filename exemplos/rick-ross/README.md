# Reel do Rick Ross — projeto editável

Projeto 3D do Reel inspirado em *Devil in a New Dress*. A composição tem 16 planos em 36,2 s. Os personagens low-poly, os objetos, os cenários, as câmeras e as animações são gerados em JavaScript, com Three.js e HyperFrames. A versão pública roda muda e preserva os tempos usados pelo movimento da boca.

## Abrir e renderizar

Com Node.js e npm instalados, abra o terminal nesta pasta.

```sh
npm ci
npm run dev
npm run check
npm run render -- --output reel.mp4
```

Use o endereço exibido pelo comando de prévia. A instalação prepara as bibliotecas a partir do npm. O render usa o navegador e o FFmpeg conforme a configuração do HyperFrames. [Documentação do HyperFrames](https://github.com/heygen-com/hyperframes)

## Trocar o personagem

1. Abra [assets/stage.js](assets/stage.js) e localize `makeBoss`. Ela ajusta rosto, cabelo, barba, corpo e acessórios sobre a base criada por `makePerson`.
2. Procure `const hero = makeBoss()` e `const heroYoung = makeBoss(...)`. São as duas versões do protagonista que aparecem nos planos. Comece pelas opções de figurino e aparência, mantendo os grupos e as articulações que `pose` e as funções de movimento usam.
3. Para adaptar um modelo com outro rig, conecte os controles desse modelo às poses e aos alvos de mãos e pés utilizados nas cenas. Revise os planos em que o personagem segura objetos, senta ou entra na limusine.

O [index.html](index.html) monta a composição, e [assets/tempos.js](assets/tempos.js) contém a duração, os cortes e as marcas usadas pelas animações. Para mudar a música, refaça essas marcações e ajuste as ações e os cortes antes de renderizar.

O exemplo distribui a parte visual editável. A trilha, a letra e o MP4 original ficam fora do pacote.