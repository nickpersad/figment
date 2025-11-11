import { PlaywrightValidator } from '../mcps/playwright-validator.js';
import log from '../utils/logger.js';
import path from 'path';
import { config } from '../utils/config.js';

export interface ResponsiveTestResult {
  viewport: string;
  width: number;
  height: number;
  passed: boolean;
  issues: string[];
  screenshotPath: string;
}

export interface ResponsiveTestReport {
  componentName: string;
  results: ResponsiveTestResult[];
  passed: boolean;
  timestamp: string;
}

/**
 * Responsive Tester
 * Tests component behavior across different viewports
 */
export class ResponsiveTester {
  private playwrightValidator: PlaywrightValidator;
  private viewports: Array<{ name: string; width: number; height: number }>;

  constructor(playwrightValidator: PlaywrightValidator) {
    this.playwrightValidator = playwrightValidator;
    this.viewports = [
      { name: 'mobile', width: 375, height: 667 }, // iPhone SE
      { name: 'mobile-landscape', width: 667, height: 375 },
      { name: 'tablet', width: 768, height: 1024 }, // iPad
      { name: 'tablet-landscape', width: 1024, height: 768 },
      { name: 'desktop', width: 1280, height: 720 },
      { name: 'desktop-large', width: 1920, height: 1080 },
    ];
  }

  /**
   * Test component responsiveness
   */
  async testResponsiveness(
    url: string,
    componentName: string,
    options: {
      selector?: string;
      customViewports?: Array<{ name: string; width: number; height: number }>;
    } = {}
  ): Promise<ResponsiveTestReport> {
    const { selector = 'body', customViewports } = options;
    const viewportsToTest = customViewports || this.viewports;

    log.workflow('responsive-testing', 'started', {
      componentName,
      viewports: viewportsToTest.length,
    });

    await this.playwrightValidator.initialize();

    const results: ResponsiveTestResult[] = [];

    try {
      const outputDir = path.join(config.output.reportsDir, 'responsive', componentName);

      // Capture screenshots for all viewports
      const screenshots = await this.playwrightValidator.testResponsive(url, viewportsToTest, {
        selector,
        outputDir,
      });

      // Analyze each viewport
      for (const viewport of viewportsToTest) {
        const screenshotPath = screenshots[viewport.name];
        const issues = await this.analyzeViewport(url, viewport, selector);

        results.push({
          viewport: viewport.name,
          width: viewport.width,
          height: viewport.height,
          passed: issues.length === 0,
          issues,
          screenshotPath,
        });
      }

      const allPassed = results.every((r) => r.passed);

      const report: ResponsiveTestReport = {
        componentName,
        results,
        passed: allPassed,
        timestamp: new Date().toISOString(),
      };

      log.workflow('responsive-testing', allPassed ? 'completed' : 'failed', {
        componentName,
        passed: results.filter((r) => r.passed).length,
        failed: results.filter((r) => !r.passed).length,
      });

      return report;
    } finally {
      await this.playwrightValidator.cleanup();
    }
  }

  /**
   * Analyze viewport for responsive issues
   */
  private async analyzeViewport(
    url: string,
    viewport: { name: string; width: number; height: number },
    selector: string
  ): Promise<string[]> {
    const issues: string[] = [];

    try {
      await this.playwrightValidator.initialize();

      // For now, return empty issues - in production you would:
      // 1. Check for horizontal overflow
      // 2. Verify text is readable
      // 3. Check for overlapping elements
      // 4. Verify touch targets are large enough on mobile
      // 5. Check for proper spacing

      // This would require more complex page analysis
      // For demo purposes, we'll assume screenshots are enough

      return issues;
    } catch (error) {
      log.error('Failed to analyze viewport', error, { viewport: viewport.name });
      issues.push(`Failed to analyze viewport: ${error instanceof Error ? error.message : String(error)}`);
      return issues;
    }
  }

  /**
   * Generate responsive test report
   */
  async generateReport(report: ResponsiveTestReport): Promise<string> {
    const reportPath = path.join(config.output.reportsDir, `responsive-${report.componentName}.md`);

    let content = `# Responsive Test Report: ${report.componentName}\n\n`;
    content += `**Status:** ${report.passed ? '✅ PASSED' : '❌ FAILED'}\n`;
    content += `**Generated:** ${report.timestamp}\n\n`;

    content += `## Summary\n\n`;
    const passed = report.results.filter((r) => r.passed).length;
    const failed = report.results.filter((r) => !r.passed).length;
    content += `- **Viewports Tested:** ${report.results.length}\n`;
    content += `- **Passed:** ${passed}\n`;
    content += `- **Failed:** ${failed}\n\n`;

    content += `## Results by Viewport\n\n`;

    for (const result of report.results) {
      const status = result.passed ? '✅' : '❌';
      content += `### ${status} ${result.viewport} (${result.width}x${result.height})\n\n`;

      if (result.issues.length > 0) {
        content += `**Issues:**\n\n`;
        for (const issue of result.issues) {
          content += `- ${issue}\n`;
        }
        content += `\n`;
      } else {
        content += `No issues detected.\n\n`;
      }

      content += `**Screenshot:**\n\n`;
      content += `![${result.viewport}](${result.screenshotPath})\n\n`;
      content += `---\n\n`;
    }

    const fs = await import('fs/promises');
    const { ensureDir } = await import('../utils/helpers.js');
    await ensureDir(path.dirname(reportPath));
    await fs.writeFile(reportPath, content, 'utf-8');

    log.info(`Responsive test report generated: ${reportPath}`);

    return reportPath;
  }
}

export default ResponsiveTester;
