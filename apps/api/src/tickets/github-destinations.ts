import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createPrivateKey } from 'node:crypto';
import { z } from 'zod';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { GithubDestinationClient } from './github-destination-client';
import { resolveTechnicalRepositories } from './technical-repository';

const projectNumber = z.int().positive().max(2147483647);
const repoName = z.string().regex(/^[a-z0-9-]{1,100}$/i);
const selection = z
  .strictObject({
    repository: repoName.optional(),
    projectNumber: projectNumber.optional(),
  })
  .refine((choice) => !choice.projectNumber || !!choice.repository);
const defaults = z.record(repoName, projectNumber);
interface Target {
  acronym: string;
  type: { prefix: string; aliases: string[] };
  specialty: string | null;
  saved: { owner: string; repository: string; projectNumber: number } | null;
}
function invalid() {
  return new BadRequestException(
    'Escolha um repositório e um projeto disponíveis para esta entrega.',
  );
}
function chooseProject(
  projects: { number: number }[],
  requested: number | undefined,
  previous: number | undefined,
  preferred: number | undefined,
  rechecking: boolean,
) {
  const valid = (number?: number) =>
    projects.find((candidate) => candidate.number === number)?.number;
  if (requested && !valid(requested)) throw invalid();
  const existing = valid(previous);
  // Nunca substituir um destino obsoleto sem uma nova escolha explícita.
  const stale = rechecking && !existing;
  const projectNumber = stale
    ? null
    : (requested ??
      existing ??
      valid(preferred) ??
      (projects.length === 1 ? projects[0].number : null));
  return { projectNumber, stale };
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
      const preferred = defaults.parse(
        JSON.parse(
          this.config.get<string>('GITHUB_DESTINATION_DEFAULT_PROJECTS') ??
            '{}',
        ),
      );
      return { appId, installationId, privateKey, owner, preferred };
    } catch {
      return null;
    }
  }
  available() {
    return !!this.settings();
  }
  async resolve(target: Target, body: unknown) {
    const settings = this.settings();
    if (!settings)
      throw new ServiceUnavailableException(
        'Consulta de destinos GitHub indisponível.',
      );
    const parsed = selection.safeParse(body);
    if (!parsed.success) throw invalid();
    const { owner, preferred } = settings;
    const { saved } = target;
    const choice = parsed.data;
    const github = await new GithubDestinationClient(settings).open();
    const { matches, selected } = resolveTechnicalRepositories(
      github.repositories,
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
    const projects = repository ? await github.projects(repository) : [];
    const { projectNumber, stale } = chooseProject(
      projects,
      choice.projectNumber,
      previous?.repository === repository ? previous.projectNumber : undefined,
      repository ? preferred[repository.toLowerCase()] : undefined,
      !!saved && !choice.repository,
    );
    return { owner, repositories, repository, projects, projectNumber, stale };
  }
}
