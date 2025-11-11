import { PlaywrightValidator } from '../mcps/playwright-validator.js';
import { FigmaClient } from '../mcps/figma-client.js';
import { VisualDiffResult, ImplementationPlan } from '../types/index.js';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import path from 'path';

/**
 * Visual Diff Validator
 * Orchestrates visual regression testing against Figma designs
 */
export class VisualDiffValidator {
  private playwrightValidator: PlaywrightValidator;
  private figmaClient: FigmaClient;

  constructor(playwrightValidator: PlaywrightValidator, figmaClient: FigmaClient) {
    this.playwrightValidator = playwrightValidator;
    this.figmaClient = figmaClient;
  }

  /**
   * Validate all components in the implementation
   */
  async validateImplementation(
    plan: ImplementationPlan,
    implementationUrl: string,
    options: {
      threshold?: number;
      selectors?: Record<string, string>;
    } = {}
  ): Promise<VisualDiffResult[]> {
    const { threshold = config.validation.visualDiffThreshold, selectors = {} } = options;

    log.workflow('visual-diff-validation', 'started', {
      componentCount: plan.componentBreakdown.length,
    });

    const results: VisualDiffResult[] = [];

    try {
      // Initialize browsers
      await this.playwrightValidator.initialize();

      // Extract file key from URL
      const { fileKey } = this.parseFigmaUrl(plan.metadata.figmaUrl);

      // Get node IDs for all components
      const nodeIds = this.collectNodeIds(plan.componentBreakdown);

      // Fetch Figma images for all components
      const figmaImages = await this.figmaClient.getImages(fileKey, nodeIds, {
        format: 'png',
        scale: 2,
      });

      // Validate each component
      for (const component of plan.componentBreakdown) {
        const selector = selectors[component.name] || `[data-component="${component.name}"]`;
        const figmaImageUrl = figmaImages[component.figmaNodeId];

        if (!figmaImageUrl) {
          log.warn(`No Figma image found for component: ${component.name}`, {
            nodeId: component.figmaNodeId,
          });
          continue;
        }

        try {
          const result = await this.playwrightValidator.validateImplementation(
            implementationUrl,
            figmaImageUrl,
            component.name,
            component.figmaNodeId,
            { selector, threshold }
          );

          results.push(result);

          if (!result.passed) {
            log.warn(`Visual validation failed for ${component.name}`, {
              accuracy: (result.accuracy * 100).toFixed(2) + '%',
            });
          }
        } catch (error) {
          log.error(`Failed to validate component: ${component.name}`, error);
        }
      }

      log.workflow('visual-diff-validation', 'completed', {
        total: results.length,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
      });

      return results;
    } finally {
      // Cleanup browsers
      await this.playwrightValidator.cleanup();
    }
  }

  /**
   * Validate a single component
   */
  async validateComponent(
    componentName: string,
    figmaNodeId: string,
    implementationUrl: string,
    figmaUrl: string,
    options: {
      selector?: string;
      threshold?: number;
    } = {}
  ): Promise<VisualDiffResult> {
    const { selector = `[data-component="${componentName}"]`, threshold = config.validation.visualDiffThreshold } =
      options;

    log.info('Validating component', { componentName, figmaNodeId });

    try {
      // Initialize browsers
      await this.playwrightValidator.initialize();

      // Extract file key
      const { fileKey } = this.parseFigmaUrl(figmaUrl);

      // Fetch Figma image
      const figmaImages = await this.figmaClient.getImages(fileKey, [figmaNodeId], {
        format: 'png',
        scale: 2,
      });

      const figmaImageUrl = figmaImages[figmaNodeId];
      if (!figmaImageUrl) {
        throw new Error(`Failed to fetch Figma image for node: ${figmaNodeId}`);
      }

      // Validate
      const result = await this.playwrightValidator.validateImplementation(
        implementationUrl,
        figmaImageUrl,
        componentName,
        figmaNodeId,
        { selector, threshold }
      );

      return result;
    } finally {
      await this.playwrightValidator.cleanup();
    }
  }

  /**
   * Generate visual diff report
   */
  async generateReport(results: VisualDiffResult[]): Promise<string> {
    const reportPath = path.join(config.output.reportsDir, 'visual-diff-report.md');

    let report = '# Visual Diff Validation Report\n\n';
    report += `**Generated:** ${new Date().toISOString()}\n\n`;

    // Summary
    const passed = results.filter((r) => r.passed).length;
    const failed = results.filter((r) => !r.passed).length;
    const avgAccuracy = results.reduce((sum, r) => sum + r.accuracy, 0) / results.length;

    report += '## Summary\n\n';
    report += `- **Total Components:** ${results.length}\n`;
    report += `- **Passed:** ${passed} ✅\n`;
    report += `- **Failed:** ${failed} ❌\n`;
    report += `- **Average Accuracy:** ${(avgAccuracy * 100).toFixed(2)}%\n\n`;

    // Detailed results
    report += '## Detailed Results\n\n';

    for (const result of results) {
      const status = result.passed ? '✅' : '❌';
      report += `### ${status} ${result.componentName}\n\n`;
      report += `- **Accuracy:** ${(result.accuracy * 100).toFixed(2)}%\n`;
      report += `- **Figma Node ID:** ${result.figmaNodeId}\n`;
      report += `- **Timestamp:** ${result.timestamp}\n\n`;

      if (result.discrepancies.length > 0) {
        report += '#### Discrepancies\n\n';
        for (const disc of result.discrepancies) {
          report += `- **${disc.severity.toUpperCase()}** (${disc.type}): ${disc.description}\n`;
          report += `  - Expected: ${disc.expected}\n`;
          report += `  - Actual: ${disc.actual}\n`;
          report += `  - Location: ${disc.location}\n\n`;
        }
      }

      report += '#### Screenshots\n\n';
      report += `- Implementation: ![Implementation](${result.screenshots.implementation})\n`;
      report += `- Figma: ![Figma](${result.screenshots.figma})\n`;
      report += `- Diff: ![Diff](${result.screenshots.diff})\n\n`;
      report += '---\n\n';
    }

    // Save report
    const fs = await import('fs/promises');
    const { ensureDir } = await import('../utils/helpers.js');
    await ensureDir(path.dirname(reportPath));
    await fs.writeFile(reportPath, report, 'utf-8');

    log.info(`Visual diff report generated: ${reportPath}`);

    return reportPath;
  }

  /**
   * Parse Figma URL
   */
  private parseFigmaUrl(url: string): { fileKey: string; nodeId?: string } {
    const fileKeyMatch = url.match(/file\/([a-zA-Z0-9]+)/);
    const nodeIdMatch = url.match(/node-id=([^&]+)/);

    if (!fileKeyMatch) {
      throw new Error('Invalid Figma URL: could not extract file key');
    }

    return {
      fileKey: fileKeyMatch[1],
      nodeId: nodeIdMatch ? decodeURIComponent(nodeIdMatch[1]) : undefined,
    };
  }

  /**
   * Collect all node IDs from component breakdown
   */
  private collectNodeIds(components: any[]): string[] {
    const nodeIds: string[] = [];

    for (const component of components) {
      nodeIds.push(component.figmaNodeId);
      if (component.children) {
        nodeIds.push(...this.collectNodeIds(component.children));
      }
    }

    return nodeIds;
  }
}

export default VisualDiffValidator;
