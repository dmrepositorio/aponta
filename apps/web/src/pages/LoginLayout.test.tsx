import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LoginLayout } from './LoginLayout';

const advance = () => act(() => vi.advanceTimersByTime(8000));
const showLogin = () =>
  render(
    <LoginLayout>
      <input aria-label="E-mail" />
    </LoginLayout>,
  );
const click = (name: string) =>
  fireEvent.click(screen.getByRole('button', { name }));

describe('Campanhas do Aponta', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('percorre as dez mensagens e volta à primeira', () => {
    showLogin();
    const messages = new Set();
    for (let n = 1; n <= 10; n++) {
      expect(screen.getByText(n + ' / 10')).toBeVisible();
      messages.add(
        screen.getByRole('complementary').querySelector('.login-message')
          ?.textContent,
      );
      advance();
    }
    expect(messages.size).toBe(10);
    expect(screen.getByText('1 / 10')).toBeVisible();
  });
  it('permite pausar, voltar, avançar e retomar sem trocar durante a entrada', () => {
    showLogin();
    click('Pausar banners');
    advance();
    expect(screen.getByText('1 / 10')).toBeVisible();
    click('Banner anterior');
    advance();
    expect(screen.getByText('10 / 10')).toBeVisible();
    click('Próximo banner');
    click('Retomar banners');
    advance();
    expect(screen.getByText('2 / 10')).toBeVisible();
    fireEvent.focus(screen.getByLabelText('E-mail'));
    advance();
    expect(screen.getByText('2 / 10')).toBeVisible();
  });
  it('inicia sem rotação com movimento reduzido', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    showLogin();
    advance();
    expect(screen.getByText('1 / 10')).toBeVisible();
  });
});
