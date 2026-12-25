import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DevelopmentTypesService } from './development-types.service';
const admin = { id: 'admin', role: 'ADMIN' } as const;
const java = {
  id: 'java',
  name: 'Java',
  prefix: 'snk-java',
  active: true,
  aliases: ['legacy'],
};
function setup() {
  const db = {
    $transaction: jest.fn().mockImplementation((run) => run(db)),
    $executeRaw: jest.fn(),
    developmentType: {
      findMany: jest.fn().mockResolvedValue([java]),
      create: jest.fn(),
      update: jest.fn(),
    },
  };
  return { db, types: new DevelopmentTypesService(db as never) };
}
it('exige ADMIN inclusive para editar', async () => {
  const { types, db } = setup();
  await expect(
    types.save({ ...admin, role: 'AGENT' }, { active: false }, 'java'),
  ).rejects.toThrow(ForbiddenException);
  expect(db.$transaction).not.toHaveBeenCalled();
});
it.each(['snk-java', 'SNK-JAVA-FISCAL', 'snk', 'legacy', 'legacy-xml'])(
  'trava conflito entre tipos por segmento ou alias %s',
  async (prefix) => {
    const { types, db } = setup();
    await expect(types.save(admin, { name: 'Outro', prefix })).rejects.toThrow(
      ConflictException,
    );
    await expect(
      types.save(admin, { name: 'Outro', prefix: 'outro', aliases: [prefix] }),
    ).rejects.toThrow(ConflictException);
    expect(db.developmentType.create).not.toHaveBeenCalled();
  },
);
it.each([
  { prefix: '-java' },
  { prefix: 'java--x' },
  { prefix: 'a'.repeat(33) },
  { prefix: 'dev', aliases: ['DEV'] },
  { aliases: ['a', 'A'] },
  { name: '  ' },
  { unknown: true },
])('rejeita configuração inválida %#', async (change) => {
  const { types } = setup();
  await expect(types.save(admin, change, 'java')).rejects.toThrow(
    BadRequestException,
  );
});
it('normaliza o tipo e aceita edição parcial do próprio registro', async () => {
  const { types, db } = setup();
  await types.save(admin, {
    name: 'JavaScript',
    prefix: 'SNK-JavaScript',
    aliases: ['JS'],
  });
  expect(db.developmentType.create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        name: 'JavaScript',
        prefix: 'snk-javascript',
        aliases: ['js'],
        active: true,
      },
    }),
  );
  await types.save(admin, { active: false }, 'java');
  expect(db.developmentType.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: 'java' },
      data: expect.objectContaining({ active: false }),
    }),
  );
});
