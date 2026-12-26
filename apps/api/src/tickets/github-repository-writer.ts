import { RepositoryPreview, RepositoryReservation } from '@prisma/client';
import { z } from 'zod';
import { GithubDestinationClient } from './github-destination-client';

const permissions = { contents: 'read', repository_creation: 'write' } as const;
const grant = z.object({
  token: z.string().min(1),
  permissions: z.strictObject({
    metadata: z.literal('read'),
    contents: z.literal('read'),
    repository_creation: z.literal('write'),
  }),
});
const repository = z.object({
  id: z.int().positive(),
  owner: z.object({ login: z.string().toLowerCase() }),
  name: z.string().toLowerCase(),
  private: z.literal(true),
  archived: z.literal(false),
  template_repository: z.object({ id: z.int().positive() }).nullish(),
  created_at: z.iso.datetime().optional(),
});
function verifiedId(
  repo: z.infer<typeof repository>,
  scope: Pick<RepositoryPreview, 'owner' | 'name' | 'templateId'>,
) {
  if (
    repo.owner.login !== scope.owner ||
    repo.name !== scope.name ||
    (repo.template_repository &&
      String(repo.template_repository.id) !== scope.templateId)
  )
    throw new Error('Destino divergente.');
  return String(repo.id);
}

export class GithubRepositoryWriter extends GithubDestinationClient {
  async prepare(preview: RepositoryPreview) {
    const { owner, name, template } = preview;
    const { path, jwt } = await this.installationAuth(true);
    const { token } = await this.send(
      path + '/access_tokens',
      jwt,
      grant,
      { permissions },
      201,
    );
    let sent = false;
    return async () => {
      if (sent) throw new Error('Tentativa já enviada.');
      sent = true;
      const result = await this.send(
        '/repos/' + owner + '/' + encodeURIComponent(template) + '/generate',
        token,
        repository,
        { owner, name, private: true, include_all_branches: false },
        201,
        // A reinspeção e a reserva não podem consumir o prazo do envio.
        AbortSignal.timeout(15000),
      );
      return verifiedId(result, preview);
    };
  }
  async reconcile(attempt: RepositoryReservation) {
    const { token } = await this.metadataToken(true);
    const result = await this.send(
      '/repos/' + attempt.owner + '/' + attempt.name,
      token,
      repository,
    );
    const remoteId = verifiedId(result, attempt);
    if (attempt.remoteId)
      return remoteId === attempt.remoteId ? remoteId : null;
    // Sem resposta de criação, um nome coincidente sozinho não comprova a origem.
    if (
      !result.template_repository ||
      !result.created_at ||
      Date.parse(result.created_at) <
        Math.floor(attempt.createdAt.getTime() / 1000) * 1000
    )
      return null;
    return remoteId;
  }
}
