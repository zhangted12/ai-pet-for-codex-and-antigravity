import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');

export const DEFAULT_ROOT_ASSETS_DIR = path.join(REPO_ROOT, 'assets');
export const DEFAULT_LINUX_ASSETS_DIR = path.join(
  REPO_ROOT,
  'packages',
  'linux-gnome',
  'extension',
  'ai-pet@local',
  'assets',
);
export const PET_DIRS = ['codex', 'antigravity'];

function sha256(filePath) {
  const hash = crypto.createHash('sha256');
  const raw = fs.readFileSync(filePath);
  if (filePath.toLowerCase().endsWith('.json')) {
    hash.update(raw.toString('utf8').replace(/\r\n/g, '\n'), 'utf8');
  } else {
    hash.update(raw);
  }
  return hash.digest('hex');
}

function listPngs(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.png'))
    .map((entry) => entry.name)
    .sort();
}

export function verifyMonorepoAssets({
  rootAssetsDir = DEFAULT_ROOT_ASSETS_DIR,
  linuxAssetsDir = DEFAULT_LINUX_ASSETS_DIR,
} = {}) {
  const missingInRoot = [];
  const missingInLinux = [];
  const extraInLinux = [];
  const mismatches = [];
  let checkedCount = 0;

  const checkFile = (relPath) => {
    const rootPath = path.join(rootAssetsDir, relPath);
    const linuxPath = path.join(linuxAssetsDir, relPath);
    const hasRoot = fs.existsSync(rootPath);
    const hasLinux = fs.existsSync(linuxPath);
    if (!hasRoot && !hasLinux) {
      missingInRoot.push(relPath);
      missingInLinux.push(relPath);
      return;
    }
    if (!hasRoot) {
      missingInRoot.push(relPath);
      return;
    }
    if (!hasLinux) {
      missingInLinux.push(relPath);
      return;
    }
    checkedCount += 1;
    if (sha256(rootPath) !== sha256(linuxPath)) {
      mismatches.push(relPath);
    }
  };

  checkFile('rig.json');

  for (const pet of PET_DIRS) {
    const rootDir = path.join(rootAssetsDir, pet);
    const linuxDir = path.join(linuxAssetsDir, pet);
    const rootPngs = listPngs(rootDir);
    const linuxPngs = listPngs(linuxDir);
    const rootSet = new Set(rootPngs);
    const linuxSet = new Set(linuxPngs);

    if (rootPngs.length === 0) {
      missingInRoot.push(`${pet}/*.png`);
    }

    for (const fileName of rootPngs) {
      const relPath = `${pet}/${fileName}`;
      if (!linuxSet.has(fileName)) {
        missingInLinux.push(relPath);
      } else {
        checkFile(relPath);
      }
    }

    for (const fileName of linuxPngs) {
      if (!rootSet.has(fileName)) {
        extraInLinux.push(`${pet}/${fileName}`);
      }
    }
  }

  const ok =
    missingInRoot.length === 0 &&
    missingInLinux.length === 0 &&
    extraInLinux.length === 0 &&
    mismatches.length === 0;

  return {
    ok,
    checkedCount,
    mismatches,
    missingInRoot,
    missingInLinux,
    extraInLinux,
  };
}

export function syncMonorepoAssets({
  rootAssetsDir = DEFAULT_ROOT_ASSETS_DIR,
  linuxAssetsDir = DEFAULT_LINUX_ASSETS_DIR,
} = {}) {
  const rigSrc = path.join(rootAssetsDir, 'rig.json');
  if (!fs.existsSync(rigSrc)) {
    throw new Error(`Missing root rig.json: ${rigSrc}`);
  }

  fs.mkdirSync(linuxAssetsDir, { recursive: true });
  fs.copyFileSync(rigSrc, path.join(linuxAssetsDir, 'rig.json'));
  let copiedCount = 1;
  let removedCount = 0;

  for (const pet of PET_DIRS) {
    const srcDir = path.join(rootAssetsDir, pet);
    const dstDir = path.join(linuxAssetsDir, pet);
    if (!fs.existsSync(srcDir)) {
      throw new Error(`Missing root pet asset directory: ${srcDir}`);
    }
    fs.mkdirSync(dstDir, { recursive: true });

    const rootPngs = listPngs(srcDir);
    const rootSet = new Set(rootPngs);

    for (const existing of listPngs(dstDir)) {
      if (!rootSet.has(existing)) {
        fs.rmSync(path.join(dstDir, existing), { force: true });
        removedCount += 1;
      }
    }

    for (const fileName of rootPngs) {
      fs.copyFileSync(path.join(srcDir, fileName), path.join(dstDir, fileName));
      copiedCount += 1;
    }
  }

  const verification = verifyMonorepoAssets({ rootAssetsDir, linuxAssetsDir });
  return { copiedCount, removedCount, verification };
}

function main(argv = process.argv.slice(2)) {
  let doSync = false;
  for (const arg of argv) {
    if (arg === '--sync') {
      doSync = true;
    } else {
      console.error(`Unknown argument: ${arg}`);
      process.exit(2);
    }
  }

  if (doSync) {
    const { copiedCount, removedCount, verification } = syncMonorepoAssets();
    console.log(
      `Synced ${copiedCount} asset(s) to packages/linux-gnome (removed ${removedCount} stale file(s)). ` +
      `Verified ${verification.checkedCount} matching file(s).`,
    );
    if (!verification.ok) {
      console.error('Post-sync verification failed:', verification);
      process.exit(1);
    }
    return;
  }

  const result = verifyMonorepoAssets();
  if (result.ok) {
    console.log(
      `Monorepo assets verified: ${result.checkedCount} file(s) match between assets/ and packages/linux-gnome/.`,
    );
    return;
  }

  console.error('Monorepo asset verification failed:');
  if (result.missingInRoot.length) {
    console.error('  Missing in root assets/:', result.missingInRoot.join(', '));
  }
  if (result.missingInLinux.length) {
    console.error('  Missing in packages/linux-gnome:', result.missingInLinux.join(', '));
  }
  if (result.extraInLinux.length) {
    console.error('  Extra in packages/linux-gnome:', result.extraInLinux.join(', '));
  }
  if (result.mismatches.length) {
    console.error('  Content mismatch:', result.mismatches.join(', '));
  }
  console.error('Run "node scripts/sync-monorepo.js --sync" to sync assets from root to packages/linux-gnome.');
  process.exit(1);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main();
}
