import { registerVaultTools } from './vault';

// Issue #914: as ferramentas chamavam /vault, que não existe; a API usa /vault/credentials.
describe('ferramentas do cofre', () => {
  const api = {
    get: jest.fn().mockResolvedValue({ data: [] }),
    post: jest.fn().mockResolvedValue({ data: {} }),
  };
  const tools: Record<string, (params?: object) => Promise<unknown>> = {};
  registerVaultTools(
    {
      registerTool: (
        name: string,
        _meta: object,
        run: () => Promise<unknown>,
      ) => {
        tools[name] = run;
      },
    } as never,
    api as never,
  );

  it('lista pela rota de credenciais', async () => {
    await tools['list_vault_credentials']();
    expect(api.get).toHaveBeenCalledWith('/vault/credentials');
  });

  it('cria pela rota de credenciais, com a observação no campo aceito pela API', async () => {
    await tools['create_vault_credential']({ name: 'VPN', notes: 'obs' });
    expect(api.post).toHaveBeenCalledWith('/vault/credentials', {
      name: 'VPN',
      description: 'obs',
    });
  });
});
