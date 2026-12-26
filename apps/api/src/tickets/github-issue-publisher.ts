import {
  BadGatewayException,
  BadRequestException,
  GatewayTimeoutException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';

const installationGrant = z.object({
  token: z.string().min(1),
  repositories: z.tuple([z.object({ full_name: z.string() })]),
  permissions: z.object({ issues: z.enum(['read', 'write']) }),
});
const createdIssue = z.object({ number: z.int().positive().max(2147483647) });

function unavailable() {
  return new ServiceUnavailableException('Integração com GitHub indisponível.');
}

function request(path: string, bearer: string, content?: object) {
  return fetch(`https://api.github.com${path}`, {
    method: content ? 'POST' : 'GET',
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      'User-Agent': 'Aponta-GitHub-App',
    },
    body: JSON.stringify(content),
  });
}

@Injectable()
export class GithubIssuePublisher {
  constructor(private readonly config: ConfigService) {}

  private credentials() {
    const appId = this.config.get<string>('GITHUB_APP_ID');
    const installationId = this.config.get<string>(
      'GITHUB_APP_INSTALLATION_ID',
    );
    const pem = this.config.get<string>('GITHUB_APP_PRIVATE_KEY');
    if (
      !appId ||
      !installationId ||
      !pem ||
      !/^[1-9]\d*$/.test(appId) ||
      !/^[1-9]\d*$/.test(installationId)
    )
      return null;
    try {
      const privateKey = createPrivateKey(pem.replaceAll('\\n', '\n'));
      if (
        privateKey.asymmetricKeyType !== 'rsa' ||
        (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
      )
        return null;
      return { appId, installationId, privateKey };
    } catch {
      return null;
    }
  }

  available() {
    return this.credentials() !== null;
  }

  async verifyIssue(repository: string, number: number) {
    const token = await this.token(repository, 'read');
    const path = '/repos/' + repository;
    const issue = await request(path + '/issues/' + number, token)
      .then(async (response) => {
        if (response.status !== 200 || response.redirected) throw unavailable();
        return createdIssue
          .extend({
            repository_url: z.string(),
            pull_request: z.never().optional(),
          })
          .safeParse(await response.json());
      })
      .catch(() => {
        throw unavailable();
      });
    if (
      !issue.success ||
      issue.data.number !== number ||
      issue.data.repository_url.toLowerCase() !==
        'https://api.github.com' + path
    )
      throw new BadRequestException(
        'Confira a issue e o repositório da entrega.',
      );
  }

  async prepare(repository: string) {
    const token = await this.token(repository, 'write');
    return (title: string, body: string) =>
      this.publish(repository, token, title, body);
  }

  private async token(repository: string, permission: 'read' | 'write') {
    const credentials = this.credentials();
    if (!credentials) throw unavailable();
    const { appId, installationId, privateKey } = credentials;
    const now = Math.floor(Date.now() / 1000);
    try {
      const jwt = new JwtService().sign(
        { iss: appId, iat: now - 60, exp: now + 480 },
        { algorithm: 'RS256', privateKey },
      );
      const response = await request(
        `/app/installations/${installationId}/access_tokens`,
        jwt,
        {
          repositories: [repository.split('/')[1]],
          permissions: { issues: permission },
        },
      );
      if (response.status !== 201) throw unavailable();
      const grant = installationGrant.parse(await response.json());
      // O pedido de token usa apenas o nome. Verifique também o proprietário devolvido.
      if (
        grant.permissions.issues !== permission ||
        grant.repositories[0].full_name.toLowerCase() !== repository
      )
        throw unavailable();
      return grant.token;
    } catch {
      throw unavailable();
    }
  }

  private async publish(
    repository: string,
    token: string,
    title: string,
    body: string,
  ) {
    try {
      const response = await request(`/repos/${repository}/issues`, token, {
        title,
        body,
      });
      if (response.status === 201)
        return createdIssue.parse(await response.json()).number;
      if ([400, 401, 403, 404, 410, 422, 429, 451].includes(response.status))
        throw new BadGatewayException('O GitHub recusou a publicação.');
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
    }
    // O POST pode ter sido efetivado mesmo quando não recebemos o número.
    throw new GatewayTimeoutException(
      'Resultado incerto. Confira o GitHub antes de tentar novamente.',
    );
  }
}
