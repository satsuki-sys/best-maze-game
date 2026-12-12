// Lanterndeep hand-in program (Node 22, standard library only).
//
// What it does, in order:
//   1. resolves the output directory (/output in the grader,
//      MAKEFUN_OUTPUT_DIR anywhere else),
//   2. clears any previous game/, screenshots/ and dossier.json there,
//   3. copies this repository's game/ and screenshots/ across file by
//      file in sorted path order, so two runs write identical bytes,
//   4. builds dossier.json with buildDossier from the kit library in
//      vendor/makefun-game.ts under this bounty's gate caps, and
//   5. prints a short summary of what was handed in.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// This bounty's gate caps: dossier text, screenshot count/size, and the
// game tree's entry count, byte total, and path length.
const GATE_CAPS = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

interface CopiedPart {
  name: string;
  files: number;
  bytes: number;
}

function listFilesSorted(root: string): string[] {
  const found: string[] = [];
  const walk = (dir: string): void => {
    const entries = readdirSync(dir, { withFileTypes: true })
      .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) found.push(full);
      else throw new Error(`refusing to hand in non-regular file: ${full}`);
    }
  };
  walk(root);
  return found.sort();
}

function copyPart(name: string): CopiedPart {
  const source = join(repoRoot, name);
  const target = join(outputDir, name);
  if (!existsSync(source)) throw new Error(`missing ${name}/ in repository`);
  rmSync(target, { recursive: true, force: true });
  mkdirSync(target, { recursive: true });
  let bytes = 0;
  const files = listFilesSorted(source);
  for (const file of files) {
    const destination = join(target, relative(source, file));
    mkdirSync(dirname(destination), { recursive: true });
    copyFileSync(file, destination);
    bytes += statSync(file).size;
  }
  return { name, files: files.length, bytes };
}

function main(): void {
  mkdirSync(outputDir, { recursive: true });
  rmSync(join(outputDir, 'dossier.json'), { force: true });

  const parts = [copyPart('game'), copyPart('screenshots')];
  for (const part of parts) {
    const label = `${part.name}/`.padEnd(13, ' ');
    console.log(`${label} ${part.files} file(s), ${part.bytes} bytes`);
  }

  const dossier = buildDossier(outputDir, GATE_CAPS);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`dossier.json  ${dossier.length} bytes`);
  console.log(`hand-in ready in ${outputDir.split(sep).join('/')}`);
}

main();
