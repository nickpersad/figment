import { FigmaClient } from '../mcps/figma-client.js';
import { PlaywrightValidator } from '../mcps/playwright-validator.js';
import { VisualDiffValidator } from '../validators/visual-diff.js';
import { AccessibilityChecker } from '../validators/accessibility-checker.js';
import { ResponsiveTester } from '../validators/responsive-tester.js';
import { ImplementationPlan, VisualDiffResult, AccessibilityReport } from '../types/index.js';
import { ResponsiveTestReport } from '../validators/responsive-tester.js';
import { readJsonFile, writeJsonFile, ensureDir } from '../utils/helpers.js';
import log from '../utils/logger.js';
import path from 'path';
import { config } from '../utils/config.js';

export interface ValidationResult {
  passed: boolean;
  visualDiff: VisualDiffResult[];
  accessibility: AccessibilityReport[];
  responsive: ResponsiveTestReport[];
  summary: {
    totalChecks: number;
    passed: number;
    failed: number;
  };
}

/**
 * Validate Implementation Workflow
 * Orchestrates all validation checks
 */
export class ValidateImplementationWorkflow {
  private figmaClient: FigmaClient;
  private playwrightValidator: PlaywrightValidator;
  private visualDiffValidator: VisualDiffValidator;
  private accessibilityChecker: AccessibilityChecker;
  private responsiveTester: ResponsiveTester;

  constructor(figmaToken?: string) {
    this.figmaClient = new FigmaClient(figmaToken);
    this.playwrightValidator = new PlaywrightValidator();
    this.visualDiffValidator = new VisualDiffValidator(this.playwrightValidator, this.figmaClient);
    this.accessibilityChecker = new AccessibilityChecker();
    this.responsiveTester = new ResponsiveTester(this.playwrightValidator);
  }

  /**
   * Execute validation workflow
   */
  async execute(
    planPath: string,
    implementationUrl: string,
    options: {
      skipVisualDiff?: boolean;
      skipAccessibility?: boolean;
      skipResponsive?: boolean;
    } = {}
  ): Promise<ValidationResult> {
    log.workflow('validation', 'started', { planPath, implementationUrl });

    try {
      // Load implementation plan
      const plan: ImplementationPlan = await readJsonFile(planPath);

      const visualDiffResults: VisualDiffResult[] = [];
      const accessibilityResults: AccessibilityReport[] = [];
      const responsiveResults: ResponsiveTestReport[] = [];

      // Run visual diff validation
      if (!options.skipVisualDiff) {
        log.info('Running visual diff validation...');
        const results = await this.visualDiffValidator.validateImplementation(plan, implementationUrl);
        visualDiffResults.push(...results);

        // Generate report
        await this.visualDiffValidator.generateReport(results);
      }

      // Run accessibility checks
      if (!options.skipAccessibility) {
        log.info('Running accessibility checks...');
        await this.accessibilityChecker.initialize();

        for (const component of plan.componentBreakdown) {
          const report = await this.accessibilityChecker.checkAccessibility(
            implementationUrl,
            component.name,
            {
              wcagLevel: config.validation.accessibilityStrictMode ? 'AAA' : 'AA',
              selector: `[data-component="${component.name}"]`,
            }
          );
          accessibilityResults.push(report);

          // Generate report for each component
          await this.accessibilityChecker.generateReport(report);
        }

        await this.accessibilityChecker.cleanup();
      }

      // Run responsive tests
      if (!options.skipResponsive) {
        log.info('Running responsive tests...');

        for (const component of plan.componentBreakdown) {
          const report = await this.responsiveTester.testResponsiveness(
            implementationUrl,
            component.name,
            {
              selector: `[data-component="${component.name}"]`,
            }
          );
          responsiveResults.push(report);

          // Generate report for each component
          await this.responsiveTester.generateReport(report);
        }
      }

      // Calculate summary
      const totalChecks =
        visualDiffResults.length + accessibilityResults.length + responsiveResults.length;
      const passed =
        visualDiffResults.filter((r) => r.passed).length +
        accessibilityResults.filter((r) => r.passed).length +
        responsiveResults.filter((r) => r.passed).length;
      const failed = totalChecks - passed;

      const result: ValidationResult = {
        passed: failed === 0,
        visualDiff: visualDiffResults,
        accessibility: accessibilityResults,
        responsive: responsiveResults,
        summary: {
          totalChecks,
          passed,
          failed,
        },
      };

      // Save validation result
      const resultPath = path.join(config.output.reportsDir, 'validation-result.json');
      await writeJsonFile(resultPath, result);

      // Generate summary report
      await this.generateSummaryReport(result);

      log.workflow('validation', result.passed ? 'completed' : 'failed', {
        totalChecks,
        passed,
        failed,
      });

      return result;
    } catch (error) {
      log.error('Validation workflow failed', error, { planPath });
      throw error;
    }
  }

  /**
   * Generate summary report
   */
  private async generateSummaryReport(result: ValidationResult): Promise<void> {
    const reportPath = path.join(config.output.reportsDir, 'validation-summary.md');

    let content = `# Validation Summary Report\n\n`;
    content += `**Status:** ${result.passed ? '✅ ALL CHECKS PASSED' : '❌ SOME CHECKS FAILED'}\n`;
    content += `**Generated:** ${new Date().toISOString()}\n\n`;

    content += `## Summary\n\n`;
    content += `- **Total Checks:** ${result.summary.totalChecks}\n`;
    content += `- **Passed:** ${result.summary.passed} ✅\n`;
    content += `- **Failed:** ${result.summary.failed} ❌\n`;
    content += `- **Success Rate:** ${((result.summary.passed / result.summary.totalChecks) * 100).toFixed(1)}%\n\n`;

    // Visual Diff Results
    content += `## Visual Diff Results\n\n`;
    content += `**Components Tested:** ${result.visualDiff.length}\n\n`;
    for (const vd of result.visualDiff) {
      const status = vd.passed ? '✅' : '❌';
      content += `- ${status} **${vd.componentName}**: ${(vd.accuracy * 100).toFixed(2)}% match\n`;
    }
    content += `\n`;

    // Accessibility Results
    content += `## Accessibility Results\n\n`;
    content += `**Components Tested:** ${result.accessibility.length}\n\n`;
    for (const acc of result.accessibility) {
      const status = acc.passed ? '✅' : '❌';
      content += `- ${status} **${acc.componentName}**: ${acc.violations.length} violations, ${acc.warnings.length} warnings\n`;
    }
    content += `\n`;

    // Responsive Results
    content += `## Responsive Results\n\n`;
    content += `**Components Tested:** ${result.responsive.length}\n\n`;
    for (const resp of result.responsive) {
      const status = resp.passed ? '✅' : '❌';
      const failedViewports = resp.results.filter((r) => !r.passed).length;
      content += `- ${status} **${resp.componentName}**: ${failedViewports} viewport(s) with issues\n`;
    }
    content += `\n`;

    await ensureDir(path.dirname(reportPath));
    const fs = await import('fs/promises');
    await fs.writeFile(reportPath, content, 'utf-8');

    log.info(`Validation summary report generated: ${reportPath}`);
  }
}

export default ValidateImplementationWorkflow;
