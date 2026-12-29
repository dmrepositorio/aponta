import { readFileSync } from 'node:fs';
import { selectorList } from '../components/ds/selectorStyles';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// #721 AC-04: texto com contraste mínimo de 4,5:1 no tema escuro. Lê os valores do próprio
// styles.css, então um token alterado sem conferir o contraste reprova aqui.
const css = readFileSync(path.resolve(__dirname, '../styles.css'), 'utf-8');

const darkVars = (() => {
  const block = css.match(/:root\[data-theme='dark'\]\s*\{([\s\S]*?)\n\}/)?.[1];
  if (!block) throw new Error('bloco :root[data-theme="dark"] não encontrado');
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [
      m[1],
      m[2],
    ]),
  );
})();

const textOverride = (family: string): string => {
  const rule = css.match(
    new RegExp(
      `:root\\[data-theme='dark'\\]\\s+:is\\(\\s*\\.text-${family}-[^{]*\\{\\s*color:\\s*(#[0-9a-f]{6})`,
      'i',
    ),
  );
  if (!rule) throw new Error(`override de texto ${family} não encontrado`);
  return rule[1];
};

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const surfaces = {
  superfície: darkVars['color-surface'],
  'fundo da página': darkVars['color-gray-80'],
  'linha em destaque': darkVars['color-gray-90'],
};

describe('tema escuro: contraste de texto (#721 AC-04)', () => {
  describe.each(Object.entries(surfaces))('sobre %s', (_name, background) => {
    it.each([400, 500, 600, 700, 800, 900])(
      'text-gray-%i tem 4,5:1 ou mais',
      (tone) => {
        expect(
          contrast(darkVars[`color-gray-${tone}`], background),
        ).toBeGreaterThanOrEqual(4.5);
      },
    );

    it.each(['brand', 'red', 'green', 'yellow', 'amber', 'petroleum'])(
      'texto %s tem 4,5:1 ou mais',
      (family) => {
        expect(
          contrast(textOverride(family), background),
        ).toBeGreaterThanOrEqual(4.5);
      },
    );
  });

  it.each([
    ['brand', 'color-brand-100'],
    ['red', 'color-red-100'],
    ['green', 'color-green-100'],
    ['yellow', 'color-yellow-100'],
    ['amber', 'color-amber-100'],
    ['petroleum', 'color-petroleum-100'],
  ])('texto %s sobre o próprio fundo de aviso (%s)', (family, token) => {
    expect(
      contrast(textOverride(family), darkVars[token]),
    ).toBeGreaterThanOrEqual(4.5);
  });

  it('o texto principal sobre cartão e página passa de 12:1', () => {
    expect(
      contrast(darkVars['color-gray-900'], darkVars['color-surface']),
    ).toBeGreaterThan(12);
  });
});

describe('tema escuro: gráfico de pizza (#721 AC-04)', () => {
  it('o texto escuro das fatias claras mantém 4,5:1', () => {
    const rule = css.match(
      /:root\[data-theme='dark'\] \.fill-gray-900 \{\s*fill:\s*(#[0-9a-f]{6})/i,
    );
    expect(rule).not.toBeNull();
    const text = (rule as RegExpMatchArray)[1];
    // brand-300, petroleum-300 e green-500 (claros nos dois temas) e gray-300 já no escuro.
    for (const slice of [
      '#6bb8a3',
      '#848d9c',
      '#449533',
      darkVars['color-gray-300'],
    ])
      expect(contrast(text, slice)).toBeGreaterThanOrEqual(4.5);
  });
});

it('AC-04: o menu compartilhado de seleção acompanha a superfície do tema', () => {
  expect(selectorList.split(' ')).toContain('bg-surface');
});

it.each([
  'tickets/TicketList',
  'tickets/TicketListTable',
  'ds/NativePicker',
  'ticket-detail/TechnicalEstimatePanel',
  'ticket-detail/OnSiteSignature',
])('AC-04: %s não fixa o fundo branco', (component) => {
  const source = readFileSync(
    path.resolve(__dirname, '../components', component + '.tsx'),
    'utf-8',
  );
  expect(source.match(/\bbg-white\b/g)).toBeNull();
});

it('AC-04: a legenda da pizza mantém tinta escura nas quatro cores claras', () => {
  const source = readFileSync(
    path.resolve(__dirname, '../components/dashboard/DashboardPieChart.tsx'),
    'utf8',
  );
  expect(source.match(/text: 'text-chart-ink'/g)).toHaveLength(4);
  const ink = css.match(/--color-chart-ink:\s*(#[0-9a-f]{6})/)?.[1];
  expect(ink).toBe('#0b0c0e');
  for (const slice of [
    '#6bb8a3',
    '#848d9c',
    '#449533',
    darkVars['color-gray-300'],
  ])
    expect(contrast(ink!, slice)).toBeGreaterThanOrEqual(4.5);
});

it('AC-04: todos os formatos de ponto parcial usam a superfície do gráfico', () => {
  expect(css).toMatch(
    /:root\[data-theme='dark'\] \[data-partial='true'\]\s*\{\s*fill: var\(--color-surface\)/,
  );
});

it.each(['ds/EzDialog', 'ds/EzModal', 'layout/AppLayout'])(
  'AC-04: %s escurece o conteúdo atrás do painel em ambos os temas',
  (component) => {
    const source = readFileSync(
      path.resolve(__dirname, '../components', component + '.tsx'),
      'utf8',
    );
    expect(source).toMatch(/bg-scrim\/(40|60)/);
    expect(css).toContain('--color-scrim: #0b0c0e');
  },
);

it('AC-04: texto branco do tooltip da série continua legível', () => {
  const chart = readFileSync(
    path.resolve(__dirname, '../components/ds/EzLineChart.tsx'),
    'utf8',
  );
  const background = chart.match(
    /role="tooltip"\s+className="[^"]*bg-([\w-]+)/,
  )?.[1];
  const token = 'color-' + background;
  const fill =
    darkVars[token] ??
    css.match(new RegExp('--' + token + ': (#[0-9a-f]{6})'))?.[1];
  expect(fill).toBeDefined();
  expect(contrast('#ffffff', fill!)).toBeGreaterThanOrEqual(4.5);
});

it('AC-04: os membros da mesa usam texto do tema e ação da marca', () => {
  const source = readFileSync(
    path.resolve(__dirname, '../components/ServiceDeskEditor.tsx'),
    'utf8',
  );
  expect(source).not.toMatch(/text-black|text-blue-600/);
});

it('AC-04: as cores do editor têm alternativas legíveis sem regravar o HTML', () => {
  const toolbar = readFileSync(
    path.resolve(__dirname, '../components/ds/EzRichTextToolbarGroups.tsx'),
    'utf8',
  );
  const colors = [...toolbar.matchAll(/value: '(#[0-9a-f]{6})'/g)];
  expect(colors).toHaveLength(6);
  for (const [, hex] of colors) {
    const rgb = [1, 3, 5]
      .map((i) => parseInt(hex.slice(i, i + 2), 16))
      .join(', ');
    const rule = css
      .split('}')
      .find(
        (block) => block.includes(hex) && block.includes('rgb(' + rgb + ')'),
      );
    expect(rule, hex).toContain('.article-content');
    expect(rule).toContain('.prose');
    const ink = rule?.match(/color:\s*(#[0-9a-f]{6})\s*!important/)?.[1];
    expect(ink).toBeDefined();
    for (const surface of Object.values(surfaces))
      expect(contrast(ink!, surface)).toBeGreaterThanOrEqual(4.5);
  }
});
