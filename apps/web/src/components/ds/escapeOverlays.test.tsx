import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { EzEntityScreenConfigModal } from './EzEntityScreenConfigModal';
import { EzFilterDrawer } from './EzFilterDrawer';
import { EzPopoverPlus } from './EzPopoverPlus';
import { EzPopup } from './EzPopup';

const esc = () => fireEvent.keyDown(document.body, { key: 'Escape' });

describe('AC-2: sobreposições do DS fecham com Esc', () => {
  it('EzPopup', () => {
    const onClose = vi.fn();
    render(
      <EzPopup trigger="t" open onClose={onClose}>
        c
      </EzPopup>,
    );
    esc();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('EzPopoverPlus', () => {
    const onClose = vi.fn();
    render(
      <EzPopoverPlus trigger="t" open onClose={onClose}>
        c
      </EzPopoverPlus>,
    );
    esc();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('EzFilterDrawer', () => {
    const onClose = vi.fn();
    render(
      <EzFilterDrawer isOpen onClose={onClose}>
        c
      </EzFilterDrawer>,
    );
    esc();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('EzEntityScreenConfigModal', () => {
    const onClose = vi.fn();
    render(
      <EzEntityScreenConfigModal
        columns={[]}
        onToggleColumn={vi.fn()}
        density="compact"
        onDensityChange={vi.fn()}
        formLayout="CASCADE"
        onFormLayoutChange={vi.fn()}
        onRestoreDefaults={vi.fn()}
        onClose={onClose}
      />,
    );
    esc();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(
      screen.getByTestId('ez-entity-screen-config-modal'),
    ).toBeInTheDocument();
  });

  it('só a camada do topo fecha: drawer sobre popup', () => {
    const closeDrawer = vi.fn();
    const closePopup = vi.fn();
    render(
      <>
        <EzPopup trigger="t" open onClose={closePopup}>
          c
        </EzPopup>
        <EzFilterDrawer isOpen onClose={closeDrawer}>
          c
        </EzFilterDrawer>
      </>,
    );
    esc();
    expect(closeDrawer).toHaveBeenCalledTimes(1);
    expect(closePopup).not.toHaveBeenCalled();
  });
});

describe('AC-8: sem listener de Esc próprio', () => {
  // Issue 676: os popovers e modais do EzEntityGrid saíram do arquivo da grade para arquivos
  // próprios; cada um continua obrigado a usar o mecanismo único, e a grade a não tratar Esc.
  it.each([
    'components/ds/EzColumnFilterPopover.tsx',
    'components/ds/EzColumnMenuPopover.tsx',
    'components/ds/EzGridCornerMenuPopover.tsx',
    'components/ds/EzGridStatisticsModal.tsx',
    'components/ds/EzGridColumnConfigModal.tsx',
    'components/ds/EzModal.tsx',
    'components/layout/AppLayout.tsx',
  ])('%s usa só o mecanismo único', (file) => {
    const src = readFileSync(resolve(__dirname, '../..', file), 'utf8');
    expect(src).not.toMatch(/key === 'Escape'/);
    expect(src).toMatch(/useEscapeLayer/);
  });

  it('components/ds/EzEntityGrid.tsx não trata Esc por conta própria', () => {
    const src = readFileSync(
      resolve(__dirname, '../..', 'components/ds/EzEntityGrid.tsx'),
      'utf8',
    );
    expect(src).not.toMatch(/key === 'Escape'/);
  });
});
