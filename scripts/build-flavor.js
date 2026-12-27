import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { FLAVOR_IDS, FLAVORS, resolveFlavor } from '../src/shared/flavors.js';
import { syncAssets } from './sync-assets.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WINDOWS_DIR = path.resolve(__dirname, '..');

export function parseBuildArgs(argv = process.argv.slice(2)) {
  let target = null;
  let dir = false;
  let dryRun = false;

  for (const arg of argv) {
    if (arg === '--dir') {
      dir = true;
    } else if (arg === '--dry-run') {
      dryRun = true;
    } else if (!arg.startsWith('-') && target === null) {
      target = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  const normalized = (target || 'all').trim().toLowerCase();
  const flavors = normalized === 'all'
    ? FLAVOR_IDS.map((id) => FLAVORS[id])
    : [resolveFlavor(normalized)];

  return { flavors, dir, dryRun };
}

export function createBuilderConfig(flavorInput, { dir = false } = {}) {
  const flavor = typeof flavorInput === 'string' ? resolveFlavor(flavorInput) : flavorInput;
  const files = [
    'package.json',
    'flavor.json',
    'electron/**/*',
    'src/**/*',
    'skins/**/*',
    'assets/rig.json',
    `assets/icons/tray-${flavor.id}.png`,
    `assets/icons/app-${flavor.id}.ico`,
  ];

  if (flavor.pets.includes('codex')) {
    files.push('assets/codex/**/*');
  } else {
    files.push('!assets/codex/**/*');
  }

  if (flavor.pets.includes('antigravity')) {
    files.push('assets/antigravity/**/*');
  } else {
    files.push('!assets/antigravity/**/*');
  }

  files.push(
    '!dist/**/*',
    '!packages/**/*',
    '!docs/**/*',
    '!.github/**/*',
    '!tests/**/*',
    '!scripts/**/*',
    '!README.md',
    '!README.zh-CN.md',
    '!Launch-AI-Pet.vbs',
    '!.electron-builder-*.json',
  );

  return {
    appId: flavor.appId,
    productName: flavor.productName,
    asar: true,
    asarUnpack: ['assets/icons/**/*'],
    artifactName: `${flavor.executableName}-\${version}-\${os}-\${arch}.\${ext}`,
    directories: {
      output: `dist/${flavor.id}`,
    },
    files,
    win: {
      icon: `assets/icons/app-${flavor.id}.ico`,
      executableName: flavor.executableName,
      signAndEditExecutable: Boolean(process.env.CSC_LINK || process.env.CI === 'true'),
      target: dir ? ['dir'] : ['nsis', 'portable'],
    },
    nsis: {
      oneClick: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: flavor.productName,
      uninstallDisplayName: flavor.productName,
      artifactName: `${flavor.executableName}-\${version}-\${os}-\${arch}-setup.\${ext}`,
    },
    portable: {
      artifactName: `${flavor.executableName}-\${version}-\${os}-\${arch}-portable.\${ext}`,
    },
  };
}

function invokeElectronBuilder(configPath, { dir = false } = {}) {
  const builderArgs = ['--win'];
  if (dir) {
    builderArgs.push('--dir');
  }
  builderArgs.push('--config', configPath, '--publish', 'never');

  const cliJs = path.join(WINDOWS_DIR, 'node_modules', 'electron-builder', 'cli.js');
  if (fs.existsSync(cliJs)) {
    const result = spawnSync(process.execPath, [cliJs, ...builderArgs], {
      cwd: WINDOWS_DIR,
      stdio: 'inherit',
      env: process.env,
    });
    if (result.error) throw result.error;
    if (result.status !== 0) {
      throw new Error(`electron-builder exited with code ${result.status}`);
    }
    return;
  }

  const binName = process.platform === 'win32' ? 'electron-builder.cmd' : 'electron-builder';
  const binPath = path.join(WINDOWS_DIR, 'node_modules', '.bin', binName);
  if (!fs.existsSync(binPath)) {
    throw new Error('electron-builder is not installed. Run "npm install" inside the windows/ directory first.');
  }

  const result = process.platform === 'win32'
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', binPath, ...builderArgs], {
      cwd: WINDOWS_DIR,
      stdio: 'inherit',
      env: process.env,
    })
    : spawnSync(binPath, builderArgs, {
      cwd: WINDOWS_DIR,
      stdio: 'inherit',
      env: process.env,
    });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(`electron-builder exited with code ${result.status}`);
  }
}

export function buildFlavor(flavorInput, { dir = false, dryRun = false } = {}) {
  const flavor = typeof flavorInput === 'string' ? resolveFlavor(flavorInput) : flavorInput;
  const config = createBuilderConfig(flavor, { dir });

  const flavorJsonPath = path.join(WINDOWS_DIR, 'flavor.json');
  const tempConfigPath = path.join(WINDOWS_DIR, `.electron-builder-${flavor.id}.json`);
  const hadPreviousFlavorJson = fs.existsSync(flavorJsonPath);
  const previousFlavorJson = hadPreviousFlavorJson ? fs.readFileSync(flavorJsonPath, 'utf8') : null;

  try {
    fs.writeFileSync(flavorJsonPath, `${JSON.stringify({ flavor: flavor.id }, null, 2)}\n`, 'utf8');
    fs.writeFileSync(tempConfigPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8');

    console.log(`\n=== Building flavor "${flavor.id}" (${flavor.productName}) -> dist/${flavor.id} ===`);
    if (dryRun) {
      console.log(JSON.stringify(config, null, 2));
      return config;
    }

    invokeElectronBuilder(tempConfigPath, { dir });
    return config;
  } finally {
    fs.rmSync(tempConfigPath, { force: true });
    if (hadPreviousFlavorJson && previousFlavorJson !== null) {
      fs.writeFileSync(flavorJsonPath, previousFlavorJson, 'utf8');
    } else {
      fs.rmSync(flavorJsonPath, { force: true });
    }
  }
}

function main() {
  const { flavors, dir, dryRun } = parseBuildArgs(process.argv.slice(2));
  syncAssets();
  for (const flavor of flavors) {
    buildFlavor(flavor, { dir, dryRun });
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main();
  } catch (err) {
    console.error(`Build failed: ${err.message}`);
    process.exit(1);
  }
}
