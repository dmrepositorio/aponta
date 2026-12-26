import { RepositoryPreview, RepositoryReservation } from '@prisma/client';
import { GithubRepositoryWriter } from './github-repository-writer';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { GithubDestinationClient } from './github-destination-client';
import { resolveTechnicalRepositories } from './technical-repository';

const repoName = z.string().regex(/^[a-z0-9-]{1,100}$/i);
const selection = z.strictObject({ repository: repoName.optional() });
interface Target {
  acronym: string;
  type: {
    prefix: string;
    aliases: string[];
    templateRepository?: string | null;
  };
  repositoryName: string;
  specialty: string | null;
  saved: { owner: string; repository: string } | null;
}
function invalid() {
  return new BadRequestException(
    'Escolha um repositório disponível para esta entrega.',
  );
}
@Injectable()
export class GithubDestinations {
  constructor(
    private readonly config: ConfigService,
    private readonly flags: FeatureFlagsService,
  ) {}
  private settings() {
    if (!this.flags.isEnabled('github-destinos')) return null;
    const appId = this.config.get<string>('GITHUB_APP_ID');
    const installationId = this.config.get<string>(
      'GITHUB_APP_INSTALLATION_ID',
    );
    const pem = this.config.get<string>('GITHUB_APP_PRIVATE_KEY');
    const owner = (
      this.config.get<string>('GITHUB_DESTINATION_OWNER') ?? 'dmrepositorio'
    )
      .trim()
      .toLowerCase();
    if (
      !pem ||
      !appId ||
      !installationId ||
      !(/^[1-9]\d*$/.test(appId) && /^[1-9]\d*$/.test(installationId)) ||
      owner.length > 39 ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(owner)
    )
      return null;
    try {
      const privateKey = createPrivateKey(pem.replaceAll('\\n', '\n'));
      if (
        privateKey.asymmetricKeyType !== 'rsa' ||
        (privateKey.asymmetricKeyDetails?.modulusLength ?? 0) < 2048
      )
        return null;
      return { appId, installationId, privateKey, owner };
    } catch {
      return null;
    }
  }
  private creationClient(
    scope: Pick<RepositoryPreview, 'owner' | 'installationId'>,
  ) {
    const settings = this.settings();
    if (
      !this.flags.isEnabled('github-criar-repositorios') ||
      !settings ||
      settings.owner !== scope.owner ||
      settings.installationId !== scope.installationId
    )
      throw new ServiceUnavailableException(
        'Confira a configuração da instalação do GitHub.',
      );
    return new GithubRepositoryWriter(settings);
  }
  async prepareCreation(preview: RepositoryPreview) {
    return this.creationClient(preview)
      .prepare(preview)
      .catch(() => {
        throw new ServiceUnavailableException(
          'Confira a permissão de criação do GitHub App.',
        );
      });
  }
  async reconcileCreation(attempt: RepositoryReservation) {
    return this.creationClient(attempt)
      .reconcile(attempt)
      .catch(() => null);
  }
  async inspectCreation(
    target: Target & {
      repositoryName: string;
      type: { templateRepository: string | null };
    },
  ) {
    const settings = this.settings();
    const unavailable = () =>
      new ServiceUnavailableException(
        'Não foi possível confirmar o acesso à organização no GitHub.',
      );
    if (!settings) throw unavailable();
    const { owner, installationId } = settings;
    const { candidates } = await new GithubDestinationClient(settings)
      .listRepositories(true)
      .catch(() => {
        throw unavailable();
      });
    const { matches } = resolveTechnicalRepositories(
      candidates,
      owner,
      target.type,
      target.acronym,
      target.specialty ?? undefined,
    );
    if (
      target.saved ||
      matches.length ||
      candidates.some(
        (r) => r.name.toLowerCase() === target.repositoryName.toLowerCase(),
      )
    )
      throw new ConflictException(
        'Confira os destinos existentes antes de criar um repositório.',
      );
    const model = candidates.find(
      (r) =>
        r.name.toLowerCase() === target.type.templateRepository?.toLowerCase(),
    );
    if (!model?.isTemplate || model.archived || !model.id)
      throw new ConflictException(
        'Peça ao administrador para configurar um modelo válido e acessível.',
      );
    return { owner, installationId, templateId: String(model.id) };
  }
  available() {
    return !!this.settings();
  }
  async privateIssueRepositories() {
    const settings = this.settings();
    if (!settings || !this.flags.isEnabled('github-issues-por-entrega'))
      return [];
    const { candidates } = await new GithubDestinationClient(
      settings,
    ).listRepositories();
    return candidates
      .filter((repo) => repo.privateIssues)
      .map((repo) => (repo.owner + '/' + repo.name).toLowerCase());
  }

  async resolve(
    target: Target,
    body: unknown,
    creation?: 'available' | 'restricted',
  ) {
    const settings = this.settings();
    if (!settings)
      throw new ServiceUnavailableException(
        'Consulta de destinos GitHub indisponível.',
      );
    const parsed = selection.safeParse(body);
    if (!parsed.success) throw invalid();
    const { owner } = settings;
    const { saved } = target;
    const choice = parsed.data;
    const { candidates, complete } = await new GithubDestinationClient(
      settings,
    ).listRepositories();
    const { matches, selected } = resolveTechnicalRepositories(
      candidates,
      owner,
      target.type,
      target.acronym,
      target.specialty ?? undefined,
    );
    const repositories = matches.map((candidate) => candidate.name);
    const previous =
      saved?.owner === owner && repositories.includes(saved.repository)
        ? saved
        : null;
    if (choice.repository && !repositories.includes(choice.repository))
      throw invalid();
    const repository =
      choice.repository ??
      (saved ? previous?.repository : selected?.name) ??
      null;
    // Um destino obsoleto exige escolha explícita, mesmo se restar só uma opção.
    const stale = !!saved && !repository;
    const result = { owner, repositories, repository, stale };
    if (!creation || matches.length || stale) return result;
    return {
      ...result,
      creation: creationOption(target, creation, complete, candidates),
    };
  }
}

function creationOption(
  target: Target,
  option: 'available' | 'restricted',
  complete: boolean,
  candidates: Awaited<
    ReturnType<GithubDestinationClient['listRepositories']>
  >['candidates'],
) {
  if (!complete) return 'incomplete';
  if (option === 'restricted') return option;
  if (
    candidates.some(
      (r) => r.name.toLowerCase() === target.repositoryName.toLowerCase(),
    )
  )
    return 'occupied';
  const model = candidates.find(
    (r) =>
      r.name.toLowerCase() === target.type.templateRepository?.toLowerCase(),
  );
  return model?.id && model.isTemplate && !model.archived
    ? 'available'
    : 'model-required';
}
