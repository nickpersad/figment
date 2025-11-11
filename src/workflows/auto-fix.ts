import Anthropic from '@anthropic-ai/sdk';
import { ValidationResult } from './validate-implementation.js';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import fs from 'fs/promises';
import path from 'path';

/**
 * Auto-Fix Workflow
 * Uses AI agent to automatically fix validation issues
 */
export class AutoFixWorkflow {
  private anthropic: Anthropic;
  private maxIterations: number;

  constructor(maxIterations: number = 3) {
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
    this.maxIterations = maxIterations;
  }

  /**
   * Execute auto-fix workflow
   */
  async execute(
    validationResult: ValidationResult,
    componentDir: string
  ): Promise<{
    fixesApplied: number;
    success: boolean;
    iterations: number;
  }> {
    log.workflow('auto-fix', 'started', {
      totalIssues: validationResult.summary.failed,
    });

    let iteration = 0;
    let fixesApplied = 0;
    let currentResult = validationResult;

    while (iteration < this.maxIterations && !currentResult.passed) {
      iteration++;
      log.info(`Auto-fix iteration ${iteration}/${this.maxIterations}`);

      // Prioritize issues
      const issues = this.prioritizeIssues(currentResult);

      if (issues.length === 0) {
        break;
      }

      // Generate fixes for top issues
      const fixes = await this.generateFixes(issues.slice(0, 5), componentDir);

      // Apply fixes
      for (const fix of fixes) {
        try {
          await this.applyFix(fix);
          fixesApplied++;
        } catch (error) {
          log.error('Failed to apply fix', error, { file: fix.filePath });
        }
      }

      // Re-validate (in a real implementation, you'd run validation again)
      // For now, we'll break after one iteration
      break;
    }

    const success = fixesApplied > 0;

    log.workflow('auto-fix', success ? 'completed' : 'failed', {
      fixesApplied,
      iterations: iteration,
    });

    return {
      fixesApplied,
      success,
      iterations: iteration,
    };
  }

  /**
   * Prioritize issues by severity
   */
  private prioritizeIssues(result: ValidationResult): Array<{
    type: string;
    severity: string;
    description: string;
    context: any;
  }> {
    const issues: Array<{
      type: string;
      severity: string;
      description: string;
      context: any;
    }> = [];

    // Add visual diff issues
    for (const vd of result.visualDiff) {
      if (!vd.passed) {
        for (const disc of vd.discrepancies) {
          issues.push({
            type: 'visual-diff',
            severity: disc.severity,
            description: disc.description,
            context: {
              componentName: vd.componentName,
              discrepancy: disc,
            },
          });
        }
      }
    }

    // Add accessibility violations
    for (const acc of result.accessibility) {
      for (const violation of acc.violations) {
        issues.push({
          type: 'accessibility',
          severity: violation.impact,
          description: violation.description,
          context: {
            componentName: acc.componentName,
            rule: violation.rule,
            fix: violation.fix,
            elements: violation.elements,
          },
        });
      }
    }

    // Add responsive issues
    for (const resp of result.responsive) {
      for (const viewportResult of resp.results) {
        if (!viewportResult.passed) {
          for (const issue of viewportResult.issues) {
            issues.push({
              type: 'responsive',
              severity: 'moderate',
              description: issue,
              context: {
                componentName: resp.componentName,
                viewport: viewportResult.viewport,
              },
            });
          }
        }
      }
    }

    // Sort by severity (critical > serious > major > moderate > minor)
    const severityOrder: Record<string, number> = {
      critical: 5,
      serious: 4,
      major: 3,
      moderate: 2,
      minor: 1,
    };

    issues.sort((a, b) => {
      return (severityOrder[b.severity] || 0) - (severityOrder[a.severity] || 0);
    });

    return issues;
  }

  /**
   * Generate fixes using AI
   */
  private async generateFixes(
    issues: Array<{ type: string; severity: string; description: string; context: any }>,
    componentDir: string
  ): Promise<Array<{ filePath: string; oldCode: string; newCode: string; reason: string }>> {
    const fixes: Array<{ filePath: string; oldCode: string; newCode: string; reason: string }> = [];

    for (const issue of issues) {
      try {
        // Read the component file
        const componentName = issue.context.componentName;
        const componentPath = path.join(componentDir, 'components', componentName, `${componentName}.tsx`);

        let currentCode: string;
        try {
          currentCode = await fs.readFile(componentPath, 'utf-8');
        } catch (error) {
          log.warn(`Component file not found: ${componentPath}`, { componentName });
          continue;
        }

        // Generate fix using AI
        const prompt = this.buildFixPrompt(issue, currentCode);

        const message = await this.anthropic.messages.create({
          model: config.anthropic.model,
          max_tokens: 2048,
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
        });

        const responseText = message.content[0].type === 'text' ? message.content[0].text : '';

        // Parse the fix from response
        const fix = this.parseFix(responseText, componentPath);

        if (fix) {
          fixes.push(fix);
        }
      } catch (error) {
        log.error('Failed to generate fix', error, { issue });
      }
    }

    return fixes;
  }

  /**
   * Build fix prompt for AI
   */
  private buildFixPrompt(issue: any, currentCode: string): string {
    return `You are an expert frontend developer fixing issues in a React component.

**Issue Type:** ${issue.type}
**Severity:** ${issue.severity}
**Description:** ${issue.description}

${issue.context.fix ? `**Suggested Fix:** ${issue.context.fix}` : ''}

**Current Code:**
\`\`\`tsx
${currentCode}
\`\`\`

Please provide a fix for this issue. Respond with ONLY the corrected code section that needs to be replaced, in the following format:

OLD_CODE:
\`\`\`tsx
[exact code to be replaced]
\`\`\`

NEW_CODE:
\`\`\`tsx
[corrected code]
\`\`\`

REASON:
[brief explanation of the fix]`;
  }

  /**
   * Parse fix from AI response
   */
  private parseFix(
    response: string,
    filePath: string
  ): { filePath: string; oldCode: string; newCode: string; reason: string } | null {
    try {
      const oldCodeMatch = response.match(/OLD_CODE:\s*```(?:tsx|typescript|jsx)?\s*([\s\S]*?)```/);
      const newCodeMatch = response.match(/NEW_CODE:\s*```(?:tsx|typescript|jsx)?\s*([\s\S]*?)```/);
      const reasonMatch = response.match(/REASON:\s*([^\n]+)/);

      if (!oldCodeMatch || !newCodeMatch) {
        return null;
      }

      return {
        filePath,
        oldCode: oldCodeMatch[1].trim(),
        newCode: newCodeMatch[1].trim(),
        reason: reasonMatch ? reasonMatch[1].trim() : 'No reason provided',
      };
    } catch (error) {
      log.error('Failed to parse fix', error);
      return null;
    }
  }

  /**
   * Apply fix to file
   */
  private async applyFix(fix: { filePath: string; oldCode: string; newCode: string; reason: string }): Promise<void> {
    log.info(`Applying fix to ${fix.filePath}`, { reason: fix.reason });

    try {
      // Read current file
      const content = await fs.readFile(fix.filePath, 'utf-8');

      // Replace old code with new code
      const updatedContent = content.replace(fix.oldCode, fix.newCode);

      if (content === updatedContent) {
        log.warn('Fix did not modify file content', { filePath: fix.filePath });
        return;
      }

      // Write back to file
      await fs.writeFile(fix.filePath, updatedContent, 'utf-8');

      log.info(`Fix applied successfully: ${fix.filePath}`);
    } catch (error) {
      log.error('Failed to apply fix', error, { filePath: fix.filePath });
      throw error;
    }
  }
}

export default AutoFixWorkflow;
