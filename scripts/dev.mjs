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

async function main() {
  const alreadyUp = await isBackendHealthy(DOTNET_URL);
  if (!alreadyUp) {
    const dotnetBin = resolveDotnetBinary();
    console.log(`[dev] Starting ASP.NET Core .NET backend on ${DOTNET_URL}...`);
    const dotnetProc = spawn(
      dotnetBin,
      [
        'run',
        '--project',
        'dotnet-backend/TalentAcquisition.Api.csproj',
        '--no-launch-profile',
        '--urls',
        DOTNET_URL,
      ],
      {
        stdio: 'inherit',
        env: { ...process.env },
      }
    );
    children.push(dotnetProc);
    dotnetProc.on('exit', (code) => {
      if (code !== null && code !== 0) {
        console.error(`[dev] .NET backend exited with code ${code}`);
        shutdown(code);
      }
    });

    const ready = await waitForBackend(DOTNET_URL);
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
