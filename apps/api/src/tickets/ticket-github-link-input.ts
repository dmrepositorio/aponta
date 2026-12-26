import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

// O GitHub trata os nomes de conta e repositório sem distinção de caixa.
const repositoryPattern =
  /^(?!.*--[^/]*\/)[a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?\/(?!\.{1,2}$)[a-z0-9_.-]{1,100}$/i;

export function allowedGithubRepositories(config?: string) {
  const names = (config ?? 'dmrepositorio/aponta')
    .split(',')
    .map((name) => name.trim())
    .filter((name) => repositoryPattern.test(name))
    .map((name) => name.toLowerCase());
  return [...new Set(names)];
}

export const optionalDeliveryId = z.string().min(1).max(128).optional();
const linkBody = z.strictObject({
  url: z.string().max(2048),
  deliveryId: optionalDeliveryId,
});
// Confira a forma original antes de qualquer normalização de pontos, porta ou credenciais.
// A consulta e a âncora não fazem parte da identidade do vínculo.
const githubPath =
  /^https:\/\/github\.com\/([a-z0-9_.-]+\/[a-z0-9_.-]+)\/(issues|pull)\/([1-9][0-9]{0,9})(?:[?#]\S*)?$/i;

export function parseGithubLink(
  body: unknown,
  repositories: string[],
  checkDelivery = false,
) {
  const result = linkBody.safeParse(body);
  const match = result.success && githubPath.exec(result.data.url);
  if (!match)
    throw new BadRequestException(
      'Informe o endereço de uma issue ou de um pull request do GitHub.',
    );
  const repository = match[1].toLowerCase();
  // Para issues técnicas, quem chama ainda precisa verificar o destino salvo
  // e a instalação antes de usar a referência. PRs nunca recebem a exceção.
  if (
    !repositories.includes(repository) &&
    !(
      checkDelivery &&
      result.data.deliveryId &&
      match[2].toLowerCase() === 'issues'
    )
  )
    throw new BadRequestException('Repositório não permitido.');
  const number = Number(match[3]);
  if (number > 2147483647) throw new BadRequestException('Número inválido.');
  const kind = match[2].toLowerCase() === 'pull' ? 'PULL_REQUEST' : 'ISSUE';
  const { deliveryId } = result.data;
  if (deliveryId && kind !== 'ISSUE')
    throw new BadRequestException('Informe a URL de uma issue.');
  return {
    repository,
    kind,
    number,
    ...(deliveryId && { deliveryId }),
  } as const;
}
