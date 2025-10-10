import { Octokit } from '@octokit/rest';
import { throttling } from '@octokit/plugin-throttling';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../../utils/logger.js';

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
    const correlationId = uuidv4();
    const startTime = Date.now();
    logger.info(
      {
        correlationId,
        method: 'GET',
        url: `/users/${username}/events`,
        params: { per_page: 100 },
      },
      'API call started'
    );
    try {
      // @ts-expect-error - listEventsForUser exists but not typed in Octokit
      const { data } = await this.octokit.rest.activity.listEventsForUser({
        username,
        per_page: 100,
      });
      const duration = Date.now() - startTime;
      logger.info(
        {
          correlationId,
          method: 'GET',
          url: `/users/${username}/events`,
          status: 200,
          duration,
        },
        'API call succeeded'
      );
      return data;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(
        {
          correlationId,
          method: 'GET',
          url: `/users/${username}/events`,
          error: (error as Error).message,
          duration,
        },
        'API call failed'
      );
      throw error;
    }
  }

  async getUserRepos(username: string, sort: 'updated' = 'updated') {
    const correlationId = uuidv4();
    const startTime = Date.now();
    logger.info(
      {
        correlationId,
        method: 'GET',
        url: `/users/${username}/repos`,
        params: { sort, per_page: 100 },
      },
      'API call started'
    );
    try {
      const { data } = await this.octokit.rest.repos.listForUser({
        username,
        sort,
        per_page: 100,
      });
      const duration = Date.now() - startTime;
      logger.info(
        {
          correlationId,
          method: 'GET',
          url: `/users/${username}/repos`,
          status: 200,
          duration,
        },
        'API call succeeded'
      );
      return data;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(
        {
          correlationId,
          method: 'GET',
          url: `/users/${username}/repos`,
          error: (error as Error).message,
          duration,
        },
        'API call failed'
      );
      throw error;
    }
  }

  async getRepoBranches(owner: string, repo: string) {
    const correlationId = uuidv4();
    const startTime = Date.now();
    logger.info(
      { correlationId, method: 'GET', url: `/repos/${owner}/${repo}/branches` },
      'API call started'
    );
    try {
      const { data } = await this.octokit.rest.repos.listBranches({
        owner,
        repo,
      });
      const duration = Date.now() - startTime;
      logger.info(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/branches`,
          status: 200,
          duration,
        },
        'API call succeeded'
      );
      return data;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/branches`,
          error: (error as Error).message,
          duration,
        },
        'API call failed'
      );
      throw error;
    }
  }

  async getBranchDetails(owner: string, repo: string, branch: string) {
    const correlationId = uuidv4();
    const startTime = Date.now();
    logger.info(
      {
        correlationId,
        method: 'GET',
        url: `/repos/${owner}/${repo}/branches/${branch}`,
      },
      'API call started'
    );
    try {
      const { data } = await this.octokit.rest.repos.getBranch({
        owner,
        repo,
        branch,
      });
      const duration = Date.now() - startTime;
      logger.info(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/branches/${branch}`,
          status: 200,
          duration,
        },
        'API call succeeded'
      );
      return data;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/branches/${branch}`,
          error: (error as Error).message,
          duration,
        },
        'API call failed'
      );
      throw error;
    }
  }

  async getRecentCommits(
    owner: string,
    repo: string,
    branch: string,
    limit: number = 10
  ) {
    const correlationId = uuidv4();
    const startTime = Date.now();
    logger.info(
      {
        correlationId,
        method: 'GET',
        url: `/repos/${owner}/${repo}/commits`,
        params: { sha: branch, per_page: limit },
      },
      'API call started'
    );
    try {
      const { data } = await this.octokit.rest.repos.listCommits({
        owner,
        repo,
        sha: branch,
        per_page: limit,
      });
      const duration = Date.now() - startTime;
      logger.info(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/commits`,
          status: 200,
          duration,
        },
        'API call succeeded'
      );
      return data;
    } catch (error) {
      const duration = Date.now() - startTime;
      logger.error(
        {
          correlationId,
          method: 'GET',
          url: `/repos/${owner}/${repo}/commits`,
          error: (error as Error).message,
          duration,
        },
        'API call failed'
      );
      throw error;
    }
  }
}
