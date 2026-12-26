import { RepositoryConfirmationService } from './repository-confirmation.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
export class RepositoryConfirmationController {
  constructor(private readonly confirmations: RepositoryConfirmationService) {}
  async confirm(
    ticketId: string,
    deliveryId: string,
    body: unknown,
    user: CurrentUserPayload,
    response: { status(code: number): unknown },
  ) {
    return this.confirmations.confirm(ticketId, deliveryId, body, user);
  }
}
