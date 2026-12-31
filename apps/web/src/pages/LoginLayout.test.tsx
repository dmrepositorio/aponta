import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loginCampaigns } from './loginCampaigns';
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
  it('mostra apenas as duas setas, sem contador', () => {
    showLogin();
    expect(screen.queryByText(/\d+ \/ 10/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(2);
    expect(
      screen.getByRole('button', { name: 'Banner anterior' }),
    ).toBeVisible();
    expect(
      screen.getByRole('button', { name: 'Próximo banner' }),
    ).toBeVisible();
  });
  it('percorre as dez mensagens e volta à primeira', () => {
    showLogin();
    const messages = new Set();
    for (let n = 1; n <= 10; n++) {
      expect(screen.getByText(loginCampaigns[n - 1].highlight)).toBeVisible();
      messages.add(
        screen.getByRole('complementary').querySelector('.login-message')
          ?.textContent,
      );
      advance();
    }
    expect(messages.size).toBe(10);
    expect(screen.getByText(loginCampaigns[0].highlight)).toBeVisible();
  });
  it('permite pausar, voltar, avançar e retomar sem trocar durante a entrada', () => {
    showLogin();
    const panel = screen.getByRole('complementary');
    fireEvent.mouseEnter(panel);
    advance();
    expect(screen.getByText(loginCampaigns[0].highlight)).toBeVisible();
    click('Banner anterior');
    advance();
    expect(screen.getByText(loginCampaigns[9].highlight)).toBeVisible();
    click('Próximo banner');
    fireEvent.mouseLeave(panel);
    advance();
    expect(screen.getByText(loginCampaigns[1].highlight)).toBeVisible();
    fireEvent.focus(screen.getByLabelText('E-mail'));
    advance();
    expect(screen.getByText(loginCampaigns[1].highlight)).toBeVisible();
  });
  it('inicia sem rotação com movimento reduzido', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion'),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    showLogin();
    advance();
    expect(screen.getByText(loginCampaigns[0].highlight)).toBeVisible();
  });
});
