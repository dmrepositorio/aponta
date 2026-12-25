import type { CurrentUserPayload } from './decorators/current-user.decorator';
export class TicketGithubLinksService {
  constructor(...dependencies: unknown[]) {}
  async read(id: string, user: CurrentUserPayload) {
    return null;
  }
  async create(id: string, body: unknown, user: CurrentUserPayload) {
    return null;
  }
  async remove(id: string, linkId: string, user: CurrentUserPayload) {
    return null;
  }
}
