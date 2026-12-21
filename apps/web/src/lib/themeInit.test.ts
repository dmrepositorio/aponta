import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

// #721 AC-05: o script que roda antes do React precisa decidir igual a src/lib/theme.ts.
const script = readFileSync(
  path.resolve(import.meta.dirname, '../../public/theme-init.js'),
  'utf-8',
);
const run = (stored: string | null, systemDark = false) => {
  document.documentElement.removeAttribute('data-theme');
  window.localStorage.clear();
  if (stored !== null) window.localStorage.setItem('aponta_theme', stored);
  vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({ matches: systemDark }));
  new Function(script)();
  return document.documentElement.getAttribute('data-theme');
};

afterEach(() => vi.unstubAllGlobals());

describe('theme-init.js (#721 AC-05)', () => {
  it('escuro guardado: já nasce escuro, sem clarão', () => {
    expect(run('dark')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });
  it('sem escolha ou valor estranho: claro', () => {
    expect(run(null)).toBe('light');
    expect(run('azul')).toBe('light');
  });
  it('sistema segue o computador', () => {
    expect(run('system', true)).toBe('dark');
    expect(run('system', false)).toBe('light');
  });
  it('AC-05: o index.html carrega o script como arquivo (a CSP bloqueia inline) e antes do CSS/JS', () => {
    const html = readFileSync(
      path.resolve(import.meta.dirname, '../../index.html'),
      'utf-8',
    );
    expect(html).toMatch(/<script src="\/theme-init\.js"><\/script>/);
    expect(html.indexOf('theme-init.js')).toBeLessThan(
      html.indexOf('/src/main.tsx'),
    );
    expect(html).not.toMatch(/<script>[^<]/);
  });
});
