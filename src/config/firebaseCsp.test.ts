import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const read = (file: string) => readFileSync(resolve(root, file), 'utf8');

const policy = (): string => {
  const config = JSON.parse(read('firebase.json')) as {
    hosting: { headers: { source: string; headers: { key: string; value: string }[] }[] };
  };
  const all = config.hosting.headers.find((entry) => entry.source === '**');
  const header = all?.headers.find((h) => h.key === 'Content-Security-Policy');
  if (!header) throw new Error('Falta Content-Security-Policy en firebase.json');
  return header.value;
};

const directive = (name: string) =>
  policy()
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name} `));

describe('Content-Security-Policy del hosting', () => {
  it('el script en línea de index.html (modo oscuro) está permitido por su hash', () => {
    const scripts = [...read('index.html').matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const code of scripts) {
      const hash = `'sha256-${createHash('sha256').update(code).digest('base64')}'`;
      expect(directive('script-src')).toContain(hash);
    }
  });

  it('no abre script-src a código en línea ni a eval', () => {
    const scripts = directive('script-src') ?? '';
    expect(scripts).not.toContain("'unsafe-inline'");
    expect(scripts).not.toContain("'unsafe-eval'");
    expect(policy()).toContain("default-src 'self'");
    expect(policy()).toContain("object-src 'none'");
    expect(policy()).toContain("frame-ancestors 'none'");
  });
});
