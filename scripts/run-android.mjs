#!/usr/bin/env node
/**
 * Foolproof local Android runner — always opens the native DTT Match APK, never Expo Go.
 *
 * Usage: npm run android
 *
 * Builds/installs when the APK is missing, the app isn't installed, or native deps changed.
 * Before rebuilds, clears stale CMake `.cxx` folders (Windows ninja "Permission denied"
 * recompaction failures after adding native modules like expo-dev-client).
 */
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PKG = 'com.brock149.dttmatch';
const ACTIVITY = `${PKG}/.MainActivity`;
const STAMP = path.join(ROOT, '.android-dev-stamp');
const APK = path.join(
  ROOT,
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'app-debug.apk'
);
const forceBuild = process.argv.includes('--build');

function log(msg) {
  console.log(`\n[android] ${msg}\n`);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
    ...opts,
  });
  if (r.status !== 0) {
    process.exit(r.status ?? 1);
  }
}

function adb(args) {
  try {
    return execFileSync('adb', args, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

function deviceReady() {
  const out = adb(['devices']);
  return /^emulator-\d+\s+device$/m.test(out) || /^[0-9a-f]+\s+device$/im.test(out);
}

function appInstalled() {
  return adb(['shell', 'pm', 'path', PKG]).includes('package:');
}

function fingerprint() {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const appJson = fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8');
  const nativeDeps = [
    'expo',
    'expo-dev-client',
    'react-native',
    'react-native-reanimated',
    'lottie-react-native',
    'expo-av',
    'expo-sqlite',
    'expo-secure-store',
    'expo-screen-orientation',
    'react-native-screens',
    'react-native-safe-area-context',
    'react-native-svg',
    '@shopify/react-native-skia',
  ];
  const depLines = nativeDeps
    .map((name) => `${name}@${pkg.dependencies?.[name] ?? pkg.devDependencies?.[name] ?? ''}`)
    .join('\n');
  const h = crypto.createHash('sha256');
  h.update(depLines);
  h.update('\n');
  h.update(appJson);
  const lock = path.join(ROOT, 'package-lock.json');
  if (fs.existsSync(lock)) {
    h.update(fs.readFileSync(lock));
  }
  return h.digest('hex');
}

function stampMatches() {
  if (!fs.existsSync(STAMP)) return false;
  return fs.readFileSync(STAMP, 'utf8').trim() === fingerprint();
}

function writeStamp() {
  fs.writeFileSync(STAMP, fingerprint());
}

function rmQuiet(p) {
  try {
    fs.rmSync(p, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

/** Stale CMake/ninja caches on Windows often fail with "Permission denied" recompaction. */
function cleanNativeCaches() {
  log('Clearing stale native CMake caches (.cxx)…');
  rmQuiet(path.join(ROOT, 'android', 'app', '.cxx'));
  const nm = path.join(ROOT, 'node_modules');
  if (!fs.existsSync(nm)) return;
  const walk = (dir, depth) => {
    if (depth > 6) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (!e.isDirectory()) continue;
      const full = path.join(dir, e.name);
      if (e.name === '.cxx') {
        rmQuiet(full);
      } else if (e.name !== '.bin' && !e.name.startsWith('.')) {
        walk(full, depth + 1);
      }
    }
  };
  walk(nm, 0);
}

function needsNativeBuild() {
  if (forceBuild) return true;
  if (!fs.existsSync(path.join(ROOT, 'android'))) return true;
  if (!fs.existsSync(APK)) return true;
  if (!appInstalled()) return true;
  if (!stampMatches()) return true;
  return false;
}

function launchNativeApp() {
  // Never touch Expo Go. Point the installed dev client at Metro.
  adb(['shell', 'am', 'force-stop', 'host.exp.exponent']);
  adb(['shell', 'am', 'force-stop', PKG]);
  adb(['reverse', 'tcp:8081', 'tcp:8081']);
  // Emulator reaches the host via 10.0.2.2; adb reverse also maps localhost.
  const metro = 'http://10.0.2.2:8081';
  const deep =
    `exp+dtt-match://expo-development-client/?url=${encodeURIComponent(metro)}`;
  const out = adb([
    'shell',
    'am',
    'start',
    '-a',
    'android.intent.action.VIEW',
    '-d',
    deep,
    '-n',
    ACTIVITY,
  ]);
  log(`Launched native DTT Match (dev client → Metro):\n${out || deep}`);
}

if (!deviceReady()) {
  log(
    'No Android device/emulator detected.\n' +
      '  Start an emulator (or plug in a phone with USB debugging), then run: npm run android'
  );
  process.exit(1);
}

if (needsNativeBuild()) {
  log(
    'Building & installing the native DTT Match app (dev client).\n' +
      '  This takes a few minutes the first time, or after native dependency changes.\n' +
      '  Expo Go will NOT be used.'
  );
  cleanNativeCaches();
  run('npx', ['expo', 'run:android', '--no-bundler']);
  writeStamp();
  log('Native APK installed. Starting Metro (dev-client)…');
} else {
  log('Native APK already installed — starting Metro (dev-client), not Expo Go.');
}

// Start Metro without Expo's --android flag (that path opens Expo Go).
const child = spawn('npx', ['expo', 'start', '--dev-client', '--port', '8081'], {
  cwd: ROOT,
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: {
    ...process.env,
    EXPO_NO_TELEMETRY: '1',
  },
});

// Give Metro a moment, then open the installed package explicitly.
setTimeout(() => {
  launchNativeApp();
}, 4000);

child.on('exit', (code) => process.exit(code ?? 0));
