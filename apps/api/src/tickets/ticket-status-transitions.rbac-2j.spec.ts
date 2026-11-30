import { ForbiddenException } from '@nestjs/common';
import { Role, TicketStatus } from '@prisma/client';
import {
  allowedStatusesFor,
  assertStatusChangeAllowed,
} from './ticket-status-transitions';

/**
 * Lote 2j (#592): a regra pura recebe a decisao ja resolvida (`canReleasePending`), como `canReopen`.
 * Sem o campo, decide pelo perfil (comportamento de hoje); com ele, o perfil e ignorado.
 */
const S = TicketStatus;
const user = (role: Role) => ({ id: `u-${role}`, role });
const pending = {
  desk: null,
  from: S.PENDING_APPROVAL,
  billed: false,
} as const;

describe('assertStatusChangeAllowed com canReleasePending explicito', () => {
  it('AGENT com canReleasePending=true libera PENDING_APPROVAL', () => {
    expect(() =>
      assertStatusChangeAllowed({
        ...pending,
        user: user(Role.AGENT),
        to: S.IN_PROGRESS,
        canReleasePending: true,
      }),
    ).not.toThrow();
  });

  it('ADMIN com canReleasePending=false nao libera PENDING_APPROVAL', () => {
    expect(() =>
      assertStatusChangeAllowed({
        ...pending,
        user: user(Role.ADMIN),
        to: S.IN_PROGRESS,
        canReleasePending: false,
      }),
    ).toThrow(ForbiddenException);
  });

  it('sem o campo decide pelo perfil: CLIENT_MASTER libera, AGENT nao', () => {
    expect(() =>
      assertStatusChangeAllowed({
        ...pending,
        user: user(Role.CLIENT_MASTER),
        to: S.RESOLVED,
      }),
    ).not.toThrow();
    expect(() =>
      assertStatusChangeAllowed({
        ...pending,
        user: user(Role.AGENT),
        to: S.RESOLVED,
      }),
    ).toThrow(ForbiddenException);
  });

  it('canReleasePending so vale para quem sai de PENDING_APPROVAL', () => {
    expect(() =>
      assertStatusChangeAllowed({
        desk: null,
        user: user(Role.AGENT),
        from: S.OPEN,
        to: S.IN_PROGRESS,
        billed: false,
        canReleasePending: false,
      }),
    ).not.toThrow();
  });
});

describe('allowedStatusesFor com canReleasePending explicito', () => {
  it('AGENT com canReleasePending=true recebe as saidas de PENDING_APPROVAL', () => {
    expect(
      allowedStatusesFor({
        ...pending,
        user: user(Role.AGENT),
        canReleasePending: true,
      }),
    ).toEqual([S.IN_PROGRESS, S.RESOLVED]);
  });

  it('ADMIN com canReleasePending=false recebe lista vazia', () => {
    expect(
      allowedStatusesFor({
        ...pending,
        user: user(Role.ADMIN),
        canReleasePending: false,
      }),
    ).toEqual([]);
  });
});
