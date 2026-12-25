import type { CurrentUserPayload } from './decorators/current-user.decorator';
export class TicketGithubIssuesService {
  constructor(...dependencies: unknown[]) {}
  async create(id: string, body: unknown, user: CurrentUserPayload) {
    return null;
  }
}
