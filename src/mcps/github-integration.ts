import { Octokit } from '@octokit/rest';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import { PRReviewResult, ReviewComment, Issue } from '../types/index.js';

/**
 * GitHub MCP Integration
 * Handles PR creation, reviews, and status updates
 */
export class GitHubIntegration {
  private octokit: Octokit;

  constructor(token?: string) {
    this.octokit = new Octokit({
      auth: token || config.github.token,
      baseUrl: config.github.apiBaseUrl,
    });

    log.info('GitHub integration initialized');
  }

  /**
   * Create a pull request
   */
  async createPullRequest(
    owner: string,
    repo: string,
    options: {
      title: string;
      body: string;
      head: string;
      base: string;
      draft?: boolean;
    }
  ): Promise<{ number: number; url: string }> {
    log.info('Creating pull request', { owner, repo, title: options.title });

    try {
      const response = await this.octokit.pulls.create({
        owner,
        repo,
        title: options.title,
        body: options.body,
        head: options.head,
        base: options.base,
        draft: options.draft || false,
      });

      log.info('Pull request created successfully', {
        number: response.data.number,
        url: response.data.html_url,
      });

      return {
        number: response.data.number,
        url: response.data.html_url,
      };
    } catch (error) {
      log.error('Failed to create pull request', error, { owner, repo });
      throw new Error(`Failed to create pull request: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Add review comments to a pull request
   */
  async addReviewComments(
    owner: string,
    repo: string,
    pullNumber: number,
    comments: ReviewComment[],
    event: 'APPROVE' | 'REQUEST_CHANGES' | 'COMMENT' = 'COMMENT'
  ): Promise<void> {
    log.info('Adding review comments to PR', {
      owner,
      repo,
      pullNumber,
      commentCount: comments.length,
      event,
    });

    try {
      // Group comments by file
      const commentsByFile: Record<string, ReviewComment[]> = {};
      for (const comment of comments) {
        if (!commentsByFile[comment.file]) {
          commentsByFile[comment.file] = [];
        }
        commentsByFile[comment.file].push(comment);
      }

      // Get the PR to get the head SHA
      const pr = await this.octokit.pulls.get({
        owner,
        repo,
        pull_number: pullNumber,
      });

      const commitId = pr.data.head.sha;

      // Create review with comments
      await this.octokit.pulls.createReview({
        owner,
        repo,
        pull_number: pullNumber,
        commit_id: commitId,
        event,
        comments: comments.map((comment) => ({
          path: comment.file,
          line: comment.line,
          body: comment.body,
        })),
      });

      log.info('Review comments added successfully', { owner, repo, pullNumber });
    } catch (error) {
      log.error('Failed to add review comments', error, { owner, repo, pullNumber });
      throw new Error(`Failed to add review comments: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Post a review summary comment
   */
  async postReviewSummary(
    owner: string,
    repo: string,
    pullNumber: number,
    reviewResult: PRReviewResult
  ): Promise<void> {
    log.info('Posting review summary', { owner, repo, pullNumber });

    try {
      const summary = this.formatReviewSummary(reviewResult);

      await this.octokit.issues.createComment({
        owner,
        repo,
        issue_number: pullNumber,
        body: summary,
      });

      log.info('Review summary posted successfully', { owner, repo, pullNumber });
    } catch (error) {
      log.error('Failed to post review summary', error, { owner, repo, pullNumber });
      throw error;
    }
  }

  /**
   * Format review result as markdown
   */
  private formatReviewSummary(result: PRReviewResult): string {
    const statusEmoji = result.passed ? '✅' : '❌';
    const checks = result.checks;

    let summary = `## ${statusEmoji} Figma-to-Code Review\n\n`;
    summary += `**Overall Status:** ${result.passed ? 'PASSED' : 'FAILED'}\n\n`;
    summary += `${result.summary}\n\n`;

    summary += `### 📊 Check Results\n\n`;

    const checkResults = [
      { name: 'Design Parity', result: checks.designParity },
      { name: 'Accessibility', result: checks.accessibility },
      { name: 'Responsiveness', result: checks.responsiveness },
      { name: 'Code Quality', result: checks.codeQuality },
      { name: 'Edge Cases', result: checks.edgeCases },
    ];

    for (const { name, result } of checkResults) {
      const icon = result.passed ? '✅' : '❌';
      const score = (result.score * 100).toFixed(0);
      summary += `- ${icon} **${name}**: ${score}%\n`;

      if (result.issues.length > 0) {
        summary += `  - ${result.issues.length} issue(s) found\n`;
      }
    }

    summary += `\n### 🔍 Issues by Severity\n\n`;

    const criticalIssues = this.getIssuesBySeverity(result, 'critical');
    const majorIssues = this.getIssuesBySeverity(result, 'major');
    const minorIssues = this.getIssuesBySeverity(result, 'minor');

    if (criticalIssues.length > 0) {
      summary += `#### 🚨 Critical (${criticalIssues.length})\n\n`;
      criticalIssues.forEach((issue, index) => {
        summary += `${index + 1}. **${issue.description}**\n`;
        summary += `   - Suggestion: ${issue.suggestion}\n`;
        if (issue.file) {
          summary += `   - Location: ${issue.file}${issue.line ? `:${issue.line}` : ''}\n`;
        }
        summary += `\n`;
      });
    }

    if (majorIssues.length > 0) {
      summary += `#### ⚠️ Major (${majorIssues.length})\n\n`;
      majorIssues.slice(0, 5).forEach((issue, index) => {
        summary += `${index + 1}. ${issue.description}\n`;
      });
      if (majorIssues.length > 5) {
        summary += `\n*...and ${majorIssues.length - 5} more*\n`;
      }
      summary += `\n`;
    }

    if (minorIssues.length > 0) {
      summary += `#### ℹ️ Minor (${minorIssues.length})\n\n`;
      summary += `See inline comments for details.\n\n`;
    }

    summary += `---\n`;
    summary += `*Generated by Figma-to-Code Workflow at ${new Date(result.timestamp).toLocaleString()}*\n`;

    return summary;
  }

  /**
   * Get issues by severity from review result
   */
  private getIssuesBySeverity(
    result: PRReviewResult,
    severity: 'critical' | 'major' | 'minor'
  ): Issue[] {
    const allIssues: Issue[] = [
      ...result.checks.designParity.issues,
      ...result.checks.accessibility.issues,
      ...result.checks.responsiveness.issues,
      ...result.checks.codeQuality.issues,
      ...result.checks.edgeCases.issues,
    ];

    return allIssues.filter((issue) => issue.severity === severity);
  }

  /**
   * Update PR status with a check
   */
  async updateCheckStatus(
    owner: string,
    repo: string,
    sha: string,
    options: {
      name: string;
      status: 'queued' | 'in_progress' | 'completed';
      conclusion?: 'success' | 'failure' | 'neutral' | 'cancelled' | 'skipped' | 'timed_out';
      output?: {
        title: string;
        summary: string;
        text?: string;
      };
    }
  ): Promise<void> {
    log.info('Updating check status', { owner, repo, sha, name: options.name });

    try {
      await this.octokit.checks.create({
        owner,
        repo,
        name: options.name,
        head_sha: sha,
        status: options.status,
        conclusion: options.conclusion,
        output: options.output,
      });

      log.info('Check status updated successfully', { owner, repo, name: options.name });
    } catch (error) {
      log.error('Failed to update check status', error, { owner, repo });
      throw error;
    }
  }

  /**
   * Get PR files
   */
  async getPRFiles(
    owner: string,
    repo: string,
    pullNumber: number
  ): Promise<Array<{ filename: string; status: string; additions: number; deletions: number }>> {
    log.info('Getting PR files', { owner, repo, pullNumber });

    try {
      const response = await this.octokit.pulls.listFiles({
        owner,
        repo,
        pull_number: pullNumber,
      });

      return response.data.map((file) => ({
        filename: file.filename,
        status: file.status,
        additions: file.additions,
        deletions: file.deletions,
      }));
    } catch (error) {
      log.error('Failed to get PR files', error, { owner, repo, pullNumber });
      throw error;
    }
  }

  /**
   * Get repository information
   */
  async getRepository(owner: string, repo: string): Promise<{ defaultBranch: string; private: boolean }> {
    try {
      const response = await this.octokit.repos.get({ owner, repo });
      return {
        defaultBranch: response.data.default_branch,
        private: response.data.private,
      };
    } catch (error) {
      log.error('Failed to get repository', error, { owner, repo });
      throw error;
    }
  }
}

export default GitHubIntegration;
