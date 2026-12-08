// Auralis Cup entry packager (Node 22, standard library only).
// Copies game/ and screenshots/ to the output directory and writes dossier.json
// using the unchanged vendored makefun-game.ts helper.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const PROJECT_ROOT = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const DOSSIER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function packageEntry(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });
  cpSync(join(PROJECT_ROOT, 'game'), join(OUTPUT_DIR, 'game'), { recursive: true });

  const screenshotsTarget = join(OUTPUT_DIR, 'screenshots');
  mkdirSync(screenshotsTarget, { recursive: true });
  const screenshotsSource = join(PROJECT_ROOT, 'screenshots');
  if (existsSync(screenshotsSource)) {
    cpSync(screenshotsSource, screenshotsTarget, { recursive: true });
  }

  try {
    const dossierPayload = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierPayload);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`Auralis Cup dossier packaging failed: ${err.message}`);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
}

packageEntry();
