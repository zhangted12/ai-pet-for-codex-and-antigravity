import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generateIcons } from './generate-icons.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WINDOWS_DIR, '..');
const DEFAULT_SOURCE_DIR = path.join(REPO_ROOT, 'extension', 'ai-pet@local', 'assets');
const DEFAULT_TARGET_DIR = path.join(WINDOWS_DIR, 'assets');
const PET_DIRS = ['codex', 'antigravity'];

function copyDirectoryPngs(srcDir, dstDir) {
  if (!fs.existsSync(srcDir)) {
    throw new Error(`Missing source asset directory: ${srcDir}`);
  }
  fs.mkdirSync(dstDir, { recursive: true });

  const sourcePngs = fs
    .readdirSync(srcDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort();

  const sourceSet = new Set(sourcePngs);
  for (const existing of fs.readdirSync(dstDir, { withFileTypes: true })) {
    if (existing.isFile() && existing.name.toLowerCase().endsWith('.png') && !sourceSet.has(existing.name)) {
      fs.rmSync(path.join(dstDir, existing.name), { force: true });
    }
  }

  for (const fileName of sourcePngs) {
    fs.copyFileSync(path.join(srcDir, fileName), path.join(dstDir, fileName));
  }
  return sourcePngs.length;
}

function countDirectoryPngs(dir) {
  if (!fs.existsSync(dir)) {
    throw new Error(`Missing asset directory: ${dir}`);
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png')).length;
}

export function syncAssets({
  sourceDir = DEFAULT_SOURCE_DIR,
  targetDir = DEFAULT_TARGET_DIR,
} = {}) {
  const rigSrc = path.join(sourceDir, 'rig.json');
  const rigTarget = path.join(targetDir, 'rig.json');
  const counts = {};

  if (fs.existsSync(rigSrc)) {
    fs.mkdirSync(targetDir, { recursive: true });
    fs.copyFileSync(rigSrc, rigTarget);

    for (const pet of PET_DIRS) {
      counts[pet] = copyDirectoryPngs(path.join(sourceDir, pet), path.join(targetDir, pet));
    }
  } else if (fs.existsSync(rigTarget)) {
    for (const pet of PET_DIRS) {
      counts[pet] = countDirectoryPngs(path.join(targetDir, pet));
    }
  } else {
    throw new Error(`Missing source rig.json: ${rigSrc}`);
  }

  const icons = generateIcons({
    assetsDir: targetDir,
    iconsDir: path.join(targetDir, 'icons'),
  });

  return { rig: true, counts, icons };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = syncAssets();
  console.log(
    `Synced assets into windows/assets: rig.json, codex (${result.counts.codex} PNGs), ` +
    `antigravity (${result.counts.antigravity} PNGs), icons (${result.icons.length} files)`,
  );
}
