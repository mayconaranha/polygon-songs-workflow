import { copyFileSync, mkdirSync } from "node:fs";

const directory = new URL("./assets/lib/", import.meta.url);
mkdirSync(directory, { recursive: true });

copyFileSync(
  new URL("./node_modules/gsap/dist/gsap.min.js", import.meta.url),
  new URL("gsap.min.js", directory)
);
copyFileSync(
  new URL("./node_modules/three/build/three.min.js", import.meta.url),
  new URL("three.min.js", directory)
);