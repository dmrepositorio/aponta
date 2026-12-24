import { CurrentUserPayload } from './decorators/current-user.decorator';
export class TicketAcceptanceService {
  constructor(...args: unknown[]) {}
  async read(id: string, user: CurrentUserPayload) {
    return null;
  }
  async create(id: string, body: unknown, user: CurrentUserPayload) {
    return null;
  }
  async confirm(
    id: string,
    requestId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    return null;
  }
  async cancel(
    id: string,
    requestId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    return null;
  }
}
