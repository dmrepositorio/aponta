import type { InternalAxiosRequestConfig } from 'axios';
import { AxiosError } from 'axios';
import { beforeEach, describe, expect, it } from 'vitest';
import { useAuthStore } from '../stores/authStore';
import { api } from './api';

// #897: senha atual errada também responde 401 e derrubava a sessão antes de a tela avisar.
describe('sessão diante de um 401', () => {
  const rejectWith = (message: string) =>
    api.post('/auth/change-password', null, {
      adapter: (config: InternalAxiosRequestConfig) =>
        Promise.reject(
          new AxiosError('401', 'ERR_BAD_REQUEST', config, null, {
            status: 401,
            statusText: '',
            headers: {},
            config,
            data: { message },
          }),
        ),
    });

  beforeEach(() => useAuthStore.setState({ token: 'fake-token' }));

  it('mantém a sessão quando só a senha atual está errada', async () => {
    await expect(rejectWith('Current password is incorrect')).rejects.toThrow();
    expect(useAuthStore.getState().token).toBe('fake-token');
  });

  it('encerra a sessão quando o token deixou de valer', async () => {
    await expect(rejectWith('User no longer exists')).rejects.toThrow();
    expect(useAuthStore.getState().token).toBeNull();
  });
});
