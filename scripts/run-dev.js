import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveFlavor } from '../src/shared/flavors.js';
import { syncAssets } from './sync-assets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');

function ensureAssetsReady(flavorId) {
  const required = [
    path.join(WINDOWS_DIR, 'assets', 'rig.json'),
    path.join(WINDOWS_DIR, 'assets', 'icons', `tray-${flavorId}.png`),
    path.join(WINDOWS_DIR, 'assets', 'icons', `app-${flavorId}.ico`),
  ];
  if (required.some((filePath) => !fs.existsSync(filePath))) {
    console.log('Assets missing, syncing assets and generating icons...');
    syncAssets();
  }
}

function resolveElectronBinary() {
  const require = createRequire(import.meta.url);
  try {
    const electronPath = require('electron');
    if (typeof electronPath === 'string' && fs.existsSync(electronPath)) {
      return electronPath;
    }
  } catch (err) {
    if (err?.code !== 'MODULE_NOT_FOUND') {
      throw err;
    }
  }
  throw new Error('Electron is not installed. Run "npm install" inside the windows/ directory first.');
}

function main() {
  const args = process.argv.slice(2);
  let flavorArg = null;
  const extraArgs = [];

  for (const arg of args) {
    if (!flavorArg && !arg.startsWith('-')) {
      flavorArg = arg;
    } else {
      extraArgs.push(arg);
    }
  }

  const flavor = resolveFlavor(flavorArg || process.env.AI_PET_FLAVOR || 'both');
  ensureAssetsReady(flavor.id);

  const electronBinary = resolveElectronBinary();
  const child = spawn(
    electronBinary,
    [WINDOWS_DIR, `--flavor=${flavor.id}`, ...extraArgs],
    {
      cwd: WINDOWS_DIR,
      stdio: 'inherit',
      env: {
        ...process.env,
        AI_PET_FLAVOR: flavor.id,
      },
    },
  );

  child.on('error', (err) => {
    console.error(`Failed to start Electron: ${err.message}`);
    process.exit(1);
  });

  child.on('exit', (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
