// Transmitir só a referência, nunca parâmetros da página ou âncoras de comentários.
export function parseReference(input: string, allowed: string[]) {
  const match =
    /^https:\/\/github\.com\/([a-z\d-]+\/[a-z\d._-]+)\/(issues|pull)\/([1-9]\d{0,9})\/?(?:[?#][^\s]*)?$/i.exec(
      input.trim(),
    );
  if (!match || Number(match[3]) > 2147483647) return null;
  const repository = match[1].toLowerCase();
  if (!allowed.includes(repository)) return null;
  return {
    repository,
    isIssue: match[2].toLowerCase() === 'issues',
    number: Number(match[3]),
    url:
      'https://github.com/' +
      repository +
      '/' +
      match[2].toLowerCase() +
      '/' +
      match[3],
  };
}
