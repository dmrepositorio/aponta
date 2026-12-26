import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { KeyObject } from 'node:crypto';
import { z } from 'zod';

const permissions = {
  metadata: 'read',
} as const;
const login = z.string().min(1).toLowerCase();
const installation = z.object({
  id: z.int().positive(),
  app_id: z.int().positive(),
  account: z.object({ login, type: z.literal('Organization') }),
  suspended_at: z.null(),
  repository_selection: z.string().optional(),
});
const grant = z.object({
  token: z.string().min(1),
  permissions: z.strictObject({
    metadata: z.literal('read'),
  }),
});
const repoPage = z.object({
  total_count: z.int().nonnegative().max(10000),
  repositories: z
    .array(
      z.object({
        owner: z.object({ login }),
        name: z.string().min(1).max(100),
        archived: z.boolean(),
        private: z.boolean().optional(),
        visibility: z.string().optional(),
        disabled: z.boolean().optional(),
        has_issues: z.boolean().optional(),
        id: z.int().positive().optional(),
        is_template: z.boolean().optional(),
      }),
    )
    .max(100),
});
function invalid() {
  return new BadGatewayException(
    'Não foi possível verificar os destinos no GitHub.',
  );
}
export interface Credentials {
  appId: string;
  installationId: string;
  owner: string;
  privateKey: KeyObject;
}

export class GithubDestinationClient {
  private readonly signal = AbortSignal.timeout(15000);
  constructor(private readonly credentials: Credentials) {}

  protected async send<T>(
    path: string,
    token: string,
    schema: z.ZodType<T>,
    body?: object,
    status = 200,
    signal = this.signal,
  ): Promise<T> {
    try {
      const response = await fetch('https://api.github.com' + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal,
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: 'Bearer ' + token,
          'User-Agent': 'Aponta-GitHub-App',
          'Content-Type': 'application/json',
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (response.status !== status || response.redirected) throw invalid();
      return schema.parse(await response.json());
    } catch (error) {
      if (
        signal.aborted ||
        (error instanceof Error && error.name === 'TimeoutError') ||
        (error instanceof DOMException && error.name === 'TimeoutError')
      )
        throw new GatewayTimeoutException(
          'Tempo esgotado ao consultar o GitHub.',
        );
      throw invalid();
    }
  }

  protected async installationAuth(requireFullAccess: boolean) {
    const { appId, installationId, owner, privateKey } = this.credentials;
    const now = Math.floor(Date.now() / 1000);
    const jwt = new JwtService().sign(
      { iss: appId, iat: now - 60, exp: now + 480 },
      { algorithm: 'RS256', privateKey },
    );
    const path = '/app/installations/' + installationId;
    const identity = await this.send(path, jwt, installation);
    if (
      (requireFullAccess && identity.repository_selection !== 'all') ||
      String(identity.id) !== installationId ||
      String(identity.app_id) !== appId ||
      identity.account.login !== owner
    )
      throw invalid();
    return { path, jwt, complete: identity.repository_selection === 'all' };
  }
  protected async metadataToken(requireFullAccess: boolean) {
    const { path, jwt, complete } =
      await this.installationAuth(requireFullAccess);
    const { token } = await this.send(
      path + '/access_tokens',
      jwt,
      grant,
      { permissions },
      201,
    );
    return { token, complete };
  }
  async listRepositories(requireFullAccess = false) {
    const { token, complete } = await this.metadataToken(requireFullAccess);
    return { complete, candidates: await this.repositories(token) };
  }

  private async repositories(token: string) {
    const repos = new Map<
      string,
      {
        name: string;
        owner: string;
        archived: boolean;
        id?: number;
        isTemplate?: boolean;
        privateIssues: boolean;
      }
    >();
    let total: number | undefined;
    for (let page = 1; page <= 100; page++) {
      const result = await this.send(
        '/installation/repositories?per_page=100&page=' + page,
        token,
        repoPage,
      );
      total ??= result.total_count;
      if (total !== result.total_count) throw invalid();
      for (const repo of result.repositories) {
        const key = repo.name.toLowerCase();
        if (repo.owner.login !== this.credentials.owner || repos.has(key))
          throw invalid();
        repos.set(key, {
          name: repo.name,
          owner: repo.owner.login,
          archived: repo.archived,
          id: repo.id,
          isTemplate: repo.is_template,
          privateIssues:
            repo.private === true &&
            repo.visibility === 'private' &&
            repo.disabled === false &&
            repo.has_issues === true &&
            !repo.archived &&
            !repo.is_template,
        });
      }
      if (repos.size === total) return [...repos.values()];
      if (!result.repositories.length || repos.size > total) throw invalid();
    }
    throw invalid();
  }
}
