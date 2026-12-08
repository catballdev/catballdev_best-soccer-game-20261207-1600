import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const sourceDirectory = dirname(fileURLToPath(import.meta.url));
const outputDirectory = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');
const sourceGameDirectory = join(sourceDirectory, 'game');
const sourceScreenshotsDirectory = join(sourceDirectory, 'screenshots');
const outputGameDirectory = join(outputDirectory, 'game');
const outputScreenshotsDirectory = join(outputDirectory, 'screenshots');
const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000
};

mkdirSync(outputDirectory, { recursive: true });
if (!existsSync(sourceScreenshotsDirectory)) mkdirSync(sourceScreenshotsDirectory, { recursive: true });
cpSync(sourceGameDirectory, outputGameDirectory, { recursive: true, force: true });
cpSync(sourceScreenshotsDirectory, outputScreenshotsDirectory, { recursive: true, force: true });

try {
  const dossier = buildDossier(outputDirectory, caps);
  const dossierContents = typeof dossier === 'string' || ArrayBuffer.isView(dossier) ? dossier : `${JSON.stringify(dossier, null, 2)}\n`;
  writeFileSync(join(outputDirectory, 'dossier.json'), dossierContents, 'utf8');
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
}
