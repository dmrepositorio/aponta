export class GithubIssuePublisher {
  constructor(config: unknown) {}
  available() {
    return false;
  }
  async prepare(repository: string) {
    return async (title: string, body: string) => 0;
  }
}
