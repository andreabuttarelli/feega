import { spawn } from 'node:child_process';
import type { Gh } from './pr-comment';

export const ghRun: Gh = (args, input) =>
  new Promise((resolve, reject) => {
    const child = spawn('gh', args, { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (chunk) => (out += chunk));
    child.stderr.on('data', (chunk) => (err += chunk));
    child.on('error', () => reject(new Error('the GitHub CLI (gh) is not installed')));
    child.on('close', (code) => (code === 0 ? resolve(out) : reject(new Error(err.trim() || `gh exited with ${code}`))));
    child.stdin.end(input ?? '');
  });
