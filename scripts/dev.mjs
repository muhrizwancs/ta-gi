import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';

const DOTNET_URL = process.env.DOTNET_BACKEND_URL || 'http://127.0.0.1:5050';
const FRONTEND_PORT = process.env.PORT || '3000';

function resolveDotnetBinary() {
  const candidates = [
    process.env.DOTNET_ROOT ? path.join(process.env.DOTNET_ROOT, process.platform === 'win32' ? 'dotnet.exe' : 'dotnet') : '',
    'dotnet',
    '/tmp/dotnet/dotnet',
    path.join(os.homedir(), '.dotnet', process.platform === 'win32' ? 'dotnet.exe' : 'dotnet'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (candidate === 'dotnet') {
      const check = spawnSync(candidate, ['--version'], { stdio: 'ignore' });
      if (check.status === 0) return candidate;
    } else if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  if (process.platform === 'linux') {
    console.log('[dev] .NET SDK not found — installing .NET 11.0.101 into /tmp/dotnet...');
    const install = spawnSync(
      'bash',
      ['-lc', 'curl -fsSL https://dot.net/v1/dotnet-install.sh -o /tmp/dotnet-install.sh && bash /tmp/dotnet-install.sh --version 11.0.101 --install-dir /tmp/dotnet'],
      { stdio: 'inherit' }
    );
    if (install.status === 0 && fs.existsSync('/tmp/dotnet/dotnet')) {
      return '/tmp/dotnet/dotnet';
    }
  }

  throw new Error('Could not find .NET SDK CLI (`dotnet`). Please install .NET 11 SDK.');
}

async function isBackendHealthy(url) {
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/api/health`);
    return res.ok;
  } catch {
    return false;
  }
}

async function waitForBackend(url, timeoutMs = 45000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isBackendHealthy(url)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

const children = [];

function shutdown(code = 0) {
  for (const child of children) {
    if (child && !child.killed) {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

function getLatestMtimeMs(dirPath) {
  let latest = 0;
  if (!fs.existsSync(dirPath)) return latest;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'bin' || entry.name === 'obj' || entry.name === 'wwwroot') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      latest = Math.max(latest, getLatestMtimeMs(full));
    } else if (/\.(cs|csproj|json)$/i.test(entry.name)) {
      latest = Math.max(latest, fs.statSync(full).mtimeMs);
    }
  }
  return latest;
}

function getPrebuiltDllPath() {
  const candidates = [
    path.join('dotnet-backend', 'bin', 'Debug', 'net11.0', 'TalentAcquisition.Api.dll'),
    path.join('dotnet-backend', 'bin', 'Debug', 'net10.0', 'TalentAcquisition.Api.dll'),
    path.join('dotnet-backend', 'bin', 'Release', 'net11.0', 'TalentAcquisition.Api.dll'),
    path.join('dotnet-backend', 'bin', 'Release', 'net10.0', 'TalentAcquisition.Api.dll'),
  ];
  for (const rel of candidates) {
    if (fs.existsSync(rel)) return rel;
  }
  return null;
}

function resolveBackendSpawnArgs(dotNetUrl) {
  const dllPath = getPrebuiltDllPath();
  if (dllPath) {
    const dllMtime = fs.statSync(dllPath).mtimeMs;
    const srcMtime = getLatestMtimeMs('dotnet-backend');
    if (dllMtime >= srcMtime) {
      return {
        args: [dllPath, '--urls', dotNetUrl],
        mode: 'prebuilt',
        dllPath,
      };
    }
  }
  return {
    args: [
      'run',
      '--project',
      'dotnet-backend/TalentAcquisition.Api.csproj',
      '--no-launch-profile',
      '--urls',
      dotNetUrl,
    ],
    mode: 'build-and-run',
    dllPath: null,
  };
}

async function main() {
  const alreadyUp = await isBackendHealthy(DOTNET_URL);
  if (!alreadyUp) {
    const dotnetBin = resolveDotnetBinary();
    const launch = resolveBackendSpawnArgs(DOTNET_URL);
    if (launch.mode === 'prebuilt') {
      console.log(`[dev] Starting pre-built ASP.NET Core backend (${launch.dllPath}) on ${DOTNET_URL}...`);
    } else {
      console.log(`[dev] Building and starting ASP.NET Core backend on ${DOTNET_URL}...`);
    }
    const dotnetEnv = { ...process.env };
    if (dotnetBin.includes(`${path.sep}tmp${path.sep}dotnet${path.sep}`) && !dotnetEnv.DOTNET_ROOT) {
      dotnetEnv.DOTNET_ROOT = '/tmp/dotnet';
    }
    const dotnetProc = spawn(dotnetBin, launch.args, {
      stdio: 'inherit',
      env: dotnetEnv,
    });
    children.push(dotnetProc);
    dotnetProc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        console.error(`[dev] .NET backend exited with code ${code}`);
        shutdown(code);
      }
    });

    const timeoutMs = launch.mode === 'prebuilt' ? 45000 : 120000;
    const ready = await waitForBackend(DOTNET_URL, timeoutMs);
    if (!ready) {
      console.error(`[dev] Timed out waiting for .NET backend at ${DOTNET_URL}/api/health`);
      shutdown(1);
      return;
    }
    console.log(`[dev] ASP.NET Core .NET backend ready at ${DOTNET_URL}`);
  } else {
    console.log(`[dev] Using existing .NET backend at ${DOTNET_URL}`);
  }

  console.log(`[dev] Starting Vite dev server on port ${FRONTEND_PORT} -> proxying /api to ${DOTNET_URL}`);
  const viteBin = path.resolve(
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'vite.cmd' : 'vite'
  );
  const viteProc = spawn(
    viteBin,
    ['--host', '0.0.0.0', '--port', String(FRONTEND_PORT)],
    {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: {
        ...process.env,
        DOTNET_BACKEND_URL: DOTNET_URL,
      },
    }
  );
  children.push(viteProc);
  viteProc.on('exit', (code) => {
    shutdown(code ?? 0);
  });
}

main().catch((err) => {
  console.error('[dev] Fatal startup error:', err);
  shutdown(1);
});
