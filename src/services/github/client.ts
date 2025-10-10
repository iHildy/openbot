import { Octokit } from '@octokit/rest';
import { throttling } from '@octokit/plugin-throttling';

const MyOctokit = Octokit.plugin(throttling);

export class GitHubClient {
  private octokit: InstanceType<typeof MyOctokit>;

  constructor(token: string) {
    this.octokit = new MyOctokit({
      auth: token,
      throttle: {
        onRateLimit: (retryAfter, options) => {
          console.warn(
            `Rate limit hit for ${options.method} ${options.url}, retrying after ${retryAfter} seconds`
          );
          return true;
        },
        onSecondaryRateLimit: (retryAfter, options) => {
          console.warn(
            `Secondary rate limit hit for ${options.method} ${options.url}`
          );
        },
      },
    });
  }

  async getUserEvents(username: string) {
    // @ts-expect-error - listEventsForUser exists but not typed in Octokit
    const { data } = await this.octokit.rest.activity.listEventsForUser({
      username,
      per_page: 100,
    });
    return data;
  }

  async getUserRepos(username: string, sort: 'updated' = 'updated') {
    const { data } = await this.octokit.rest.repos.listForUser({
      username,
      sort,
      per_page: 100,
    });
    return data;
  }

  async getRepoBranches(owner: string, repo: string) {
    const { data } = await this.octokit.rest.repos.listBranches({
      owner,
      repo,
    });
    return data;
  }

  async getBranchDetails(owner: string, repo: string, branch: string) {
    const { data } = await this.octokit.rest.repos.getBranch({
      owner,
      repo,
      branch,
    });
    return data;
  }

  async getRecentCommits(
    owner: string,
    repo: string,
    branch: string,
    limit: number = 10
  ) {
    const { data } = await this.octokit.rest.repos.listCommits({
      owner,
      repo,
      sha: branch,
      per_page: limit,
    });
    return data;
  }
}
