import { Test } from '@nestjs/testing';
import { AppModule } from '../../app.module';
import { AgendaAccess } from '../../agenda/agenda-access';
import { AgendaService } from '../../agenda/agenda.service';
import { PermissionsService } from '../../permissions/permissions.service';
import { TicketTransitionAccess } from '../../tickets/ticket-transition-access';
import { TicketsService } from '../../tickets/tickets.service';
import { UserAccess } from '../../users/user-access';
import { UsersService } from '../../users/users.service';

/**
 * Lote 2j (#592): `UsersService.access` e `UserAccess.permissions` sao `@Optional()`, entao um provider
 * esquecido nao da erro: so faz o servico decidir por perfil mesmo com a flag ligada. Compila o AppModule
 * real e prova que cada dependencia chegou. (TicketTransitionAccess e AgendaAccess sao obrigatorias nos services.)
 */
describe('injecao dos acessos do lote 2j no AppModule real', () => {
  let moduleRef: Awaited<
    ReturnType<ReturnType<typeof Test.createTestingModule>['compile']>
  >;

  const previous = process.env.JWT_SECRET;
  beforeAll(async () => {
    process.env.JWT_SECRET = 'valor-de-teste-sem-segredo-real';
    moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
  });
  afterAll(async () => {
    await moduleRef?.close();
    if (previous === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previous;
  });

  const get = (token: unknown) =>
    moduleRef.get(token as any, { strict: false }) as Record<string, any>;

  it('UsersService recebe o UserAccess, e ele recebe o PermissionsService', () => {
    const users = get(UsersService);
    expect(users['access']).toBeInstanceOf(UserAccess);
    expect(users['access']['permissions']).toBeInstanceOf(PermissionsService);
  });

  it('TicketsService recebe o TicketTransitionAccess com as permissoes', () => {
    const tickets = get(TicketsService);
    expect(tickets['transitionAccess']).toBeInstanceOf(TicketTransitionAccess);
    expect(tickets['transitionAccess']['permissions']).toBeInstanceOf(
      PermissionsService,
    );
  });

  it('AgendaService recebe o AgendaAccess com as permissoes', () => {
    const agenda = get(AgendaService);
    expect(agenda['access']).toBeInstanceOf(AgendaAccess);
    expect(agenda['access']['permissions']).toBeInstanceOf(PermissionsService);
  });

  it('o UserAccess do modulo de grupos tambem recebe o PermissionsService', () => {
    const accesses = moduleRef
      .select(
        require('../../permission-groups/permission-groups.module')
          .PermissionGroupsModule,
      )
      .get(UserAccess, { strict: false }) as Record<string, any>;
    expect(accesses['permissions']).toBeInstanceOf(PermissionsService);
  });
});
