import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';

it.each([CreateOrganizationDto, UpdateOrganizationDto])(
  'normaliza sem inventar acrônimo para %p',
  async (dto) => {
    const values = { name: 'Cliente', cnpj: '12345678901234' };
    const normalized = plainToInstance(dto, { ...values, acronym: ' AbC0 ' });
    expect(normalized).toMatchObject({ acronym: 'abc0' });
    for (const acronym of [undefined, null, 'a', 'a'.repeat(32)])
      expect(
        await validate(plainToInstance(dto, { ...values, acronym })),
      ).toEqual([]);
    for (const acronym of [' ', 'abc-def', 'a'.repeat(33), 'á', 55])
      expect(
        await validate(plainToInstance(dto, { ...values, acronym })),
      ).toContainEqual(expect.objectContaining({ property: 'acronym' }));
  },
);
