import { BadGatewayException, GatewayTimeoutException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { KeyObject } from 'node:crypto';
import { z } from 'zod';

const permissions = {
  metadata: 'read',
  organization_projects: 'read',
} as const;
const login = z.string().min(1).toLowerCase();
const installation = z.object({
  id: z.int().positive(),
  app_id: z.int().positive(),
  account: z.object({ login, type: z.literal('Organization') }),
  suspended_at: z.null(),
});
const grant = z.object({
  token: z.string().min(1),
  permissions: z.strictObject({
    metadata: z.literal('read'),
    organization_projects: z.literal('read'),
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
      }),
    )
    .max(100),
});
const project = z.object({
  owner: z.object({ __typename: z.string().min(1), login }),
  title: z.string().min(1),
  number: z.int().positive().max(2147483647),
  closed: z.boolean(),
});
const graphResponse = z.object({
  errors: z.array(z.unknown()).max(0).optional(),
  ['data']: z.object({
    repository: z.object({
      name: z.string(),
      owner: z.object({ login }),
      isArchived: z.literal(false),
      projectsV2: z.object({
        nodes: z.array(project).max(100),
        pageInfo: z.object({
          hasNextPage: z.boolean(),
          endCursor: z.string().min(1).nullable(),
        }),
      }),
    }),
  }),
});
// Consultar a conexão do repositório limita o resultado aos projetos associados.
const query = `query LinkedProjects($owner:String!, $name:String!, $after:String) {
 repository(owner:$owner, name:$name) {
   name owner { login } isArchived
   projectsV2(first:100, after:$after) {
     pageInfo { hasNextPage endCursor }
     nodes { number title closed owner { __typename ... on Organization { login } ... on User { login } } }
   }
 }
}`;

function invalid() {
  return new BadGatewayException(
    'Não foi possível verificar os destinos no GitHub.',
  );
}
interface Credentials {
  appId: string;
  installationId: string;
  owner: string;
  privateKey: KeyObject;
}

export class GithubDestinationClient {
  private readonly signal = AbortSignal.timeout(15000);
  constructor(private readonly credentials: Credentials) {}

  private async send<T>(
    path: string,
    token: string,
    schema: z.ZodType<T>,
    body?: object,
    status = 200,
  ): Promise<T> {
    try {
      const response = await fetch('https://api.github.com' + path, {
        method: body ? 'POST' : 'GET',
        redirect: 'error',
        signal: this.signal,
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
        this.signal.aborted ||
        (error instanceof Error && error.name === 'TimeoutError') ||
        (error instanceof DOMException && error.name === 'TimeoutError')
      )
        throw new GatewayTimeoutException(
          'Tempo esgotado ao consultar o GitHub.',
        );
      throw invalid();
    }
  }

  async open() {
    const { appId, installationId, owner, privateKey } = this.credentials;
    const now = Math.floor(Date.now() / 1000);
    const jwt = new JwtService().sign(
      { iss: appId, iat: now - 60, exp: now + 480 },
      { algorithm: 'RS256', privateKey },
    );
    const path = '/app/installations/' + installationId;
    const identity = await this.send(path, jwt, installation);
    if (
      String(identity.id) !== installationId ||
      String(identity.app_id) !== appId ||
      identity.account.login !== owner
    )
      throw invalid();
    const { token } = await this.send(
      path + '/access_tokens',
      jwt,
      grant,
      { permissions },
      201,
    );
    return {
      repositories: await this.repositories(token),
      projects: (name: string) => this.projects(token, name),
    };
  }

  private async repositories(token: string) {
    const repos = new Map<
      string,
      { name: string; owner: string; archived: boolean }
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
        });
      }
      if (repos.size === total) return [...repos.values()];
      if (!result.repositories.length || repos.size > total) throw invalid();
    }
    throw invalid();
  }

  private async projects(token: string, name: string) {
    const { owner } = this.credentials;
    const projects = new Map<number, { number: number; title: string }>();
    const cursors = new Set<string>();
    let after: string | null = null;
    for (let page = 1; page <= 100; page++) {
      const result: z.infer<typeof graphResponse> = await this.send(
        '/graphql',
        token,
        graphResponse,
        { query, variables: { owner, name, after } },
      );
      const repo = result.data.repository;
      if (repo.owner.login !== owner || repo.name !== name) throw invalid();
      const { nodes, pageInfo } = repo.projectsV2;
      for (const entry of nodes) {
        if (
          entry.closed ||
          entry.owner.__typename !== 'Organization' ||
          entry.owner.login !== owner
        )
          continue;
        if (projects.has(entry.number)) throw invalid();
        projects.set(entry.number, {
          number: entry.number,
          title: entry.title,
        });
      }
      if (!pageInfo.hasNextPage) return [...projects.values()];
      after = pageInfo.endCursor;
      if (!after || !nodes.length || cursors.has(after)) throw invalid();
      cursors.add(after);
    }
    throw invalid();
  }
}
