import { RepositoryPreviewService } from './repository-preview.service';
import { CurrentUserPayload } from './decorators/current-user.decorator';
export class RepositoryCreationController {
  constructor(private readonly previews: RepositoryPreviewService) {}
  preview(
    ticketId: string,
    deliveryId: string,
    body: unknown,
    user: CurrentUserPayload,
  ) {
    return this.previews.preview(ticketId, deliveryId, body, user);
  }
}
