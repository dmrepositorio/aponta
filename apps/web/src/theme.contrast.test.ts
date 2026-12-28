import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// AC-04 e AC-06 da #721: o par de cores que é legível no claro continua legível no escuro.
const SOURCE = join(process.cwd(), 'src');
const css = readFileSync(join(SOURCE, 'styles.css'), 'utf8');
const [lightCss, darkCss] = css.split(":root[data-theme='dark'] {");

const readPalette = (block: string) =>
  Object.fromEntries(
    [...block.matchAll(/--color-([a-z]+(?:-\d+)?): (#[0-9a-f]{6})/g)].map(
      ([, name, hex]) => [name, hex],
    ),
  );
const light: Record<string, string> = {
  white: '#ffffff',
  ...readPalette(lightCss),
};
const dark = readPalette(darkCss.split('\n}')[0]);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(text: string, background: string) {
  const [lighter, darker] = [luminance(text), luminance(background)].sort(
    (a, b) => b - a,
  );
  return (lighter + 0.05) / (darker + 0.05);
}

const sources = readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
  .filter((file) => /\.tsx?$/.test(file) && !/\.(test|stories)\./.test(file))
  .map((file) => readFileSync(join(SOURCE, file), 'utf8'));

/** Cores de texto e de fundo escritas no mesmo texto de classes, mais todo texto sobre as superfícies. */
function usedPairs() {
  const pairs = new Set<string>();
  const texts = new Set<string>();
  const colors = (classes: string, kind: 'text' | 'bg') =>
    [
      ...classes.matchAll(
        new RegExp(`(?<![\\w:-])${kind}-(white|[a-z]+-\\d+)(?![\\w/-])`, 'g'),
      ),
    ].map(([, name]) => name);
  for (const source of sources)
    for (const [literal] of source.matchAll(/'[^'\n]*'|"[^"\n]*"/g))
      for (const text of colors(literal, 'text')) {
        const backgrounds = colors(literal, 'bg');
        if (backgrounds.length === 0) texts.add(text);
        for (const background of backgrounds)
          pairs.add(`${text} ${background}`);
      }
  for (const text of texts)
    for (const surface of ['white', 'gray-80', 'gray-90'])
      pairs.add(`${text} ${surface}`);
  return [...pairs].map((pair) => pair.split(' '));
}

describe('tema escuro', () => {
  it('redefine todas as cores do tema claro', () => {
    expect(Object.keys(light).filter((name) => !dark[name])).toEqual([]);
  });

  it('mantém 4,5:1 em todo par que tem 4,5:1 no claro', () => {
    const pairs = usedPairs().filter(
      ([text, background]) =>
        light[text] &&
        light[background] &&
        contrast(light[text], light[background]) >= 4.5,
    );
    expect(pairs.length).toBeGreaterThan(50);
    const illegible = pairs
      .map(([text, background]) => ({
        pair: `${text} em ${background}`,
        ratio: Number(contrast(dark[text], dark[background]).toFixed(2)),
      }))
      .filter(({ ratio }) => ratio < 4.5);
    expect(illegible).toEqual([]);
  });
});
