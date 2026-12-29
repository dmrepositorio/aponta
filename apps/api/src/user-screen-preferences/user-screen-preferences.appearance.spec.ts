import { BadRequestException } from '@nestjs/common';
import { UserScreenPreferencesService } from './user-screen-preferences.service';

// #721: o tema (claro, escuro, sistema) é uma preferência por usuário na tela `appearance`,
// pela API que já existe; sem migração de banco, porque a linha guarda JSON.
function setup() {
  const rows = new Map<string, { data: unknown }>();
  const prisma: any = {
    userScreenPreference: {
      findUnique: jest.fn(
        async ({ where }: any) =>
          rows.get(
            `${where.userId_screen.userId}|${where.userId_screen.screen}`,
          ) ?? null,
      ),
      upsert: jest.fn(async ({ where, create }: any) => {
        const row = { data: create.data };
        rows.set(
          `${where.userId_screen.userId}|${where.userId_screen.screen}`,
          row,
        );
        return row;
      }),
    },
  };
  return new UserScreenPreferencesService(prisma);
}

describe('UserScreenPreferences: tela appearance (#721)', () => {
  it.each(['light', 'dark', 'system'])(
    'AC-02: grava e relê o tema %s',
    async (theme) => {
      const service = setup();
      await service.put('u-1', 'appearance', { theme });
      await expect(service.get('u-1', 'appearance')).resolves.toEqual({
        theme,
      });
    },
  );

  it('AC-02: sem preferência gravada devolve vazio (o cliente usa o padrão Claro)', async () => {
    await expect(setup().get('u-1', 'appearance')).resolves.toEqual({});
  });

  it.each(['blue', '', 1, null, 'DARK'])(
    'recusa tema inválido %p',
    async (theme) => {
      await expect(
        setup().put('u-1', 'appearance', { theme } as any),
      ).rejects.toThrow(BadRequestException);
    },
  );

  it('AC-07: cada usuário lê só a própria preferência', async () => {
    const service = setup();
    await service.put('u-1', 'appearance', { theme: 'dark' });
    await expect(service.get('u-2', 'appearance')).resolves.toEqual({});
  });

  it('recusa campo desconhecido na tela appearance', async () => {
    await expect(
      setup().put('u-1', 'appearance', { theme: 'dark', accent: 'red' }),
    ).rejects.toThrow(BadRequestException);
  });
});
