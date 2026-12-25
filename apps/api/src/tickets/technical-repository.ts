import { z } from 'zod';

export const repositorySegment = z
  .string()
  .trim()
  .max(32)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/i)
  .toLowerCase();

interface RepositoryCandidate {
  name: string;
  owner: string;
  archived: boolean;
}
interface NamingRule {
  prefix: string;
  aliases: string[];
}

export function technicalRepositoryName(
  prefix: string,
  acronym: string,
  specialty?: string,
) {
  return [prefix, specialty, acronym].filter(Boolean).join('-');
}

function matchesRule(
  name: string,
  prefix: string,
  suffix: string,
  specialty?: string,
) {
  if (specialty)
    return name === technicalRepositoryName(prefix, suffix, specialty);
  if (name === technicalRepositoryName(prefix, suffix)) return true;
  if (!name.startsWith(prefix + '-') || !name.endsWith('-' + suffix))
    return false;
  const middle = name.slice(prefix.length + 1, -suffix.length - 1);
  return (
    middle === middle.trim() && repositorySegment.safeParse(middle).success
  );
}

// O chamador fornece somente os repositórios acessíveis à instalação.
// Uma falha na consulta não autoriza propor a criação de um novo repositório.
export function resolveTechnicalRepositories<T extends RepositoryCandidate>(
  candidates: readonly T[] | null,
  owner: string,
  rule: NamingRule,
  acronym: string,
  specialty?: string,
) {
  if (!candidates)
    throw new Error('Não foi possível consultar os repositórios.');
  const prefixes = [rule.prefix, ...rule.aliases];
  const matches = candidates.filter(
    (candidate) =>
      !candidate.archived &&
      candidate.owner.toLowerCase() === owner.toLowerCase() &&
      prefixes.some((prefix) =>
        matchesRule(candidate.name.toLowerCase(), prefix, acronym, specialty),
      ),
  );
  return { matches, selected: matches.length === 1 ? matches[0] : null };
}
