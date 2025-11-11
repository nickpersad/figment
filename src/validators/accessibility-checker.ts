import { chromium, Browser, Page } from '@playwright/test';
import { AccessibilityReport, AccessibilityViolation, AccessibilityWarning } from '../types/index.js';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import path from 'path';

/**
 * Accessibility Checker
 * Validates WCAG 2.1 compliance and accessibility best practices
 */
export class AccessibilityChecker {
  private browser: Browser | null = null;

  /**
   * Initialize browser
   */
  async initialize(): Promise<void> {
    this.browser = await chromium.launch();
  }

  /**
   * Cleanup browser
   */
  async cleanup(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /**
   * Check accessibility of a page
   */
  async checkAccessibility(
    url: string,
    componentName: string,
    options: {
      wcagLevel?: 'A' | 'AA' | 'AAA';
      selector?: string;
    } = {}
  ): Promise<AccessibilityReport> {
    const { wcagLevel = 'AA', selector } = options;

    log.workflow('accessibility-check', 'started', { componentName, wcagLevel });

    if (!this.browser) {
      await this.initialize();
    }

    const page = await this.browser!.newPage();
    const violations: AccessibilityViolation[] = [];
    const warnings: AccessibilityWarning[] = [];

    try {
      await page.goto(url, { waitUntil: 'networkidle' });

      // Get the target element or use body
      const target = selector ? await page.locator(selector) : page.locator('body');

      // Run accessibility checks
      await this.checkColorContrast(page, target, violations);
      await this.checkAriaAttributes(page, target, violations, warnings);
      await this.checkKeyboardAccessibility(page, target, violations);
      await this.checkFocusIndicators(page, target, violations);
      await this.checkSemanticHTML(page, target, warnings);
      await this.checkImageAltText(page, target, violations);
      await this.checkFormLabels(page, target, violations);
      await this.checkHeadingHierarchy(page, target, warnings);

      const passed = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').length === 0;

      const report: AccessibilityReport = {
        componentName,
        wcagLevel,
        passed,
        violations,
        warnings,
        timestamp: new Date().toISOString(),
      };

      log.workflow('accessibility-check', passed ? 'completed' : 'failed', {
        componentName,
        violations: violations.length,
        warnings: warnings.length,
      });

      return report;
    } catch (error) {
      log.error('Accessibility check failed', error, { componentName });
      throw error;
    } finally {
      await page.close();
    }
  }

  /**
   * Check color contrast
   */
  private async checkColorContrast(page: Page, target: any, violations: AccessibilityViolation[]): Promise<void> {
    const elements = await target.locator('*').all();

    for (const element of elements) {
      try {
        const computed = await element.evaluate((el: any) => {
          const style = window.getComputedStyle(el);
          return {
            color: style.color,
            backgroundColor: style.backgroundColor,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight,
            tagName: el.tagName,
          };
        });

        // Check if element has text
        const text = await element.textContent();
        if (!text || text.trim().length === 0) continue;

        const ratio = this.calculateContrastRatioFromCSS(computed.color, computed.backgroundColor);
        const isLargeText = this.isLargeText(computed.fontSize, computed.fontWeight);

        const minRatio = isLargeText ? 3 : 4.5;

        if (ratio < minRatio) {
          violations.push({
            rule: 'color-contrast',
            impact: 'serious',
            description: `Insufficient color contrast ratio: ${ratio.toFixed(2)}:1 (minimum ${minRatio}:1)`,
            elements: [computed.tagName],
            fix: 'Increase the contrast between foreground and background colors',
          });
        }
      } catch (error) {
        // Skip elements that can't be evaluated
        continue;
      }
    }
  }

  /**
   * Check ARIA attributes
   */
  private async checkAriaAttributes(
    page: Page,
    target: any,
    violations: AccessibilityViolation[],
    warnings: AccessibilityWarning[]
  ): Promise<void> {
    // Check for required ARIA labels
    const interactiveElements = await target.locator('button, a, input, select, textarea').all();

    for (const element of interactiveElements) {
      const attrs = await element.evaluate((el: any) => ({
        hasAriaLabel: el.hasAttribute('aria-label'),
        hasAriaLabelledBy: el.hasAttribute('aria-labelledby'),
        hasTitle: el.hasAttribute('title'),
        hasTextContent: el.textContent?.trim().length > 0,
        tagName: el.tagName,
      }));

      if (!attrs.hasAriaLabel && !attrs.hasAriaLabelledBy && !attrs.hasTitle && !attrs.hasTextContent) {
        violations.push({
          rule: 'aria-label',
          impact: 'serious',
          description: `Interactive element ${attrs.tagName} missing accessible name`,
          elements: [attrs.tagName],
          fix: 'Add aria-label, aria-labelledby, or visible text content',
        });
      }
    }

    // Check for invalid ARIA attributes
    const elementsWithAria = await target.locator('[aria-*]').all();

    for (const element of elementsWithAria) {
      const invalidAttrs = await element.evaluate((el: any) => {
        const attrs = [];
        for (const attr of el.attributes) {
          if (attr.name.startsWith('aria-')) {
            // Basic validation (in reality, you'd check against ARIA spec)
            if (!attr.value) {
              attrs.push(attr.name);
            }
          }
        }
        return attrs;
      });

      if (invalidAttrs.length > 0) {
        warnings.push({
          rule: 'aria-valid-attr-value',
          description: `Empty ARIA attributes: ${invalidAttrs.join(', ')}`,
          elements: invalidAttrs,
          recommendation: 'Provide valid values for all ARIA attributes',
        });
      }
    }
  }

  /**
   * Check keyboard accessibility
   */
  private async checkKeyboardAccessibility(
    page: Page,
    target: any,
    violations: AccessibilityViolation[]
  ): Promise<void> {
    const interactiveElements = await target.locator('button, a, input, select, textarea, [onclick]').all();

    for (const element of interactiveElements) {
      const attrs = await element.evaluate((el: any) => ({
        tabIndex: el.getAttribute('tabindex'),
        isNegativeTabIndex: el.getAttribute('tabindex') === '-1',
        hasOnClick: el.hasAttribute('onclick') || el.onclick !== null,
        isButton: el.tagName === 'BUTTON',
        isLink: el.tagName === 'A',
        isInput: ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName),
        tagName: el.tagName,
      }));

      // Check for negative tabindex on interactive elements
      if (attrs.isNegativeTabIndex && (attrs.isButton || attrs.isLink || attrs.isInput)) {
        violations.push({
          rule: 'keyboard-accessible',
          impact: 'serious',
          description: `Interactive element ${attrs.tagName} has tabindex="-1", making it inaccessible via keyboard`,
          elements: [attrs.tagName],
          fix: 'Remove tabindex="-1" or use tabindex="0" to make it keyboard accessible',
        });
      }

      // Check for click handlers on non-interactive elements
      if (attrs.hasOnClick && !attrs.isButton && !attrs.isLink && !attrs.isInput) {
        violations.push({
          rule: 'keyboard-accessible',
          impact: 'moderate',
          description: `Element ${attrs.tagName} has click handler but may not be keyboard accessible`,
          elements: [attrs.tagName],
          fix: 'Use a button element or add keyboard event handlers (onKeyDown)',
        });
      }
    }
  }

  /**
   * Check focus indicators
   */
  private async checkFocusIndicators(page: Page, target: any, violations: AccessibilityViolation[]): Promise<void> {
    const focusableElements = await target.locator('a, button, input, select, textarea, [tabindex]').all();

    for (const element of focusableElements) {
      try {
        await element.focus();
        const hasOutline = await element.evaluate((el: any) => {
          const style = window.getComputedStyle(el);
          return (
            style.outline !== 'none' &&
            style.outline !== '0px' &&
            style.outlineWidth !== '0px' &&
            style.outlineStyle !== 'none'
          );
        });

        if (!hasOutline) {
          violations.push({
            rule: 'focus-indicator',
            impact: 'serious',
            description: 'Focusable element missing visible focus indicator',
            elements: [await element.evaluate((el: any) => el.tagName)],
            fix: 'Add visible focus styles (outline, border, shadow)',
          });
        }
      } catch (error) {
        // Skip elements that can't be focused
        continue;
      }
    }
  }

  /**
   * Check semantic HTML
   */
  private async checkSemanticHTML(page: Page, target: any, warnings: AccessibilityWarning[]): Promise<void> {
    // Check for div/span used as buttons
    const divButtons = await target.locator('div[onclick], span[onclick], div[role="button"], span[role="button"]').all();

    if (divButtons.length > 0) {
      warnings.push({
        rule: 'semantic-html',
        description: `${divButtons.length} non-semantic elements used as buttons`,
        elements: ['div', 'span'],
        recommendation: 'Use <button> element instead of div/span for interactive elements',
      });
    }

    // Check for proper heading usage
    const headings = await target.locator('h1, h2, h3, h4, h5, h6').all();
    if (headings.length === 0) {
      warnings.push({
        rule: 'semantic-html',
        description: 'No heading elements found',
        elements: [],
        recommendation: 'Use heading elements (h1-h6) to structure content',
      });
    }
  }

  /**
   * Check image alt text
   */
  private async checkImageAltText(page: Page, target: any, violations: AccessibilityViolation[]): Promise<void> {
    const images = await target.locator('img').all();

    for (const image of images) {
      const attrs = await image.evaluate((el: any) => ({
        hasAlt: el.hasAttribute('alt'),
        alt: el.getAttribute('alt'),
        role: el.getAttribute('role'),
      }));

      if (!attrs.hasAlt && attrs.role !== 'presentation' && attrs.role !== 'none') {
        violations.push({
          rule: 'img-alt',
          impact: 'critical',
          description: 'Image missing alt text',
          elements: ['img'],
          fix: 'Add alt attribute with descriptive text or role="presentation" if decorative',
        });
      }
    }
  }

  /**
   * Check form labels
   */
  private async checkFormLabels(page: Page, target: any, violations: AccessibilityViolation[]): Promise<void> {
    const inputs = await target.locator('input:not([type="hidden"]), select, textarea').all();

    for (const input of inputs) {
      const attrs = await input.evaluate((el: any) => ({
        hasLabel: !!el.labels?.length,
        hasAriaLabel: el.hasAttribute('aria-label'),
        hasAriaLabelledBy: el.hasAttribute('aria-labelledby'),
        id: el.id,
        type: el.type,
      }));

      if (!attrs.hasLabel && !attrs.hasAriaLabel && !attrs.hasAriaLabelledBy) {
        violations.push({
          rule: 'form-label',
          impact: 'critical',
          description: `Form input (type: ${attrs.type}) missing associated label`,
          elements: ['input'],
          fix: 'Add <label> element or aria-label attribute',
        });
      }
    }
  }

  /**
   * Check heading hierarchy
   */
  private async checkHeadingHierarchy(page: Page, target: any, warnings: AccessibilityWarning[]): Promise<void> {
    const headings = await target.locator('h1, h2, h3, h4, h5, h6').all();

    const levels = await Promise.all(
      headings.map((h) => h.evaluate((el: any) => parseInt(el.tagName.substring(1))))
    );

    for (let i = 1; i < levels.length; i++) {
      const prev = levels[i - 1];
      const curr = levels[i];

      if (curr > prev + 1) {
        warnings.push({
          rule: 'heading-hierarchy',
          description: `Heading hierarchy skipped from h${prev} to h${curr}`,
          elements: [`h${prev}`, `h${curr}`],
          recommendation: 'Use heading levels in sequential order',
        });
      }
    }
  }

  /**
   * Calculate contrast ratio from CSS colors
   */
  private calculateContrastRatioFromCSS(fgColor: string, bgColor: string): number {
    // Simplified contrast calculation
    // In production, you'd parse the CSS colors and use the proper formula
    const fg = this.parseColor(fgColor);
    const bg = this.parseColor(bgColor);

    const l1 = this.relativeLuminance(fg);
    const l2 = this.relativeLuminance(bg);

    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);

    return (lighter + 0.05) / (darker + 0.05);
  }

  /**
   * Parse CSS color to RGB
   */
  private parseColor(color: string): { r: number; g: number; b: number } {
    // Simplified parser - in production use a proper CSS color parser
    const rgb = color.match(/\d+/g);
    if (rgb && rgb.length >= 3) {
      return {
        r: parseInt(rgb[0]) / 255,
        g: parseInt(rgb[1]) / 255,
        b: parseInt(rgb[2]) / 255,
      };
    }
    return { r: 0, g: 0, b: 0 };
  }

  /**
   * Calculate relative luminance
   */
  private relativeLuminance(rgb: { r: number; g: number; b: number }): number {
    const { r, g, b } = rgb;
    const rsRGB = r <= 0.03928 ? r / 12.92 : Math.pow((r + 0.055) / 1.055, 2.4);
    const gsRGB = g <= 0.03928 ? g / 12.92 : Math.pow((g + 0.055) / 1.055, 2.4);
    const bsRGB = b <= 0.03928 ? b / 12.92 : Math.pow((b + 0.055) / 1.055, 2.4);

    return 0.2126 * rsRGB + 0.7152 * gsRGB + 0.0722 * bsRGB;
  }

  /**
   * Check if text is large
   */
  private isLargeText(fontSize: string, fontWeight: string): boolean {
    const size = parseFloat(fontSize);
    const weight = parseInt(fontWeight);

    return (size >= 18 && weight >= 400) || (size >= 14 && weight >= 700);
  }

  /**
   * Generate accessibility report
   */
  async generateReport(report: AccessibilityReport): Promise<string> {
    const reportPath = path.join(config.output.reportsDir, `accessibility-${report.componentName}.md`);

    let content = `# Accessibility Report: ${report.componentName}\n\n`;
    content += `**WCAG Level:** ${report.wcagLevel}\n`;
    content += `**Status:** ${report.passed ? '✅ PASSED' : '❌ FAILED'}\n`;
    content += `**Generated:** ${report.timestamp}\n\n`;

    content += `## Summary\n\n`;
    content += `- **Violations:** ${report.violations.length}\n`;
    content += `- **Warnings:** ${report.warnings.length}\n\n`;

    if (report.violations.length > 0) {
      content += `## Violations\n\n`;
      for (const violation of report.violations) {
        content += `### ${violation.impact.toUpperCase()}: ${violation.rule}\n\n`;
        content += `**Description:** ${violation.description}\n\n`;
        content += `**Affected Elements:** ${violation.elements.join(', ')}\n\n`;
        content += `**Fix:** ${violation.fix}\n\n`;
        content += `---\n\n`;
      }
    }

    if (report.warnings.length > 0) {
      content += `## Warnings\n\n`;
      for (const warning of report.warnings) {
        content += `### ${warning.rule}\n\n`;
        content += `**Description:** ${warning.description}\n\n`;
        content += `**Affected Elements:** ${warning.elements.join(', ')}\n\n`;
        content += `**Recommendation:** ${warning.recommendation}\n\n`;
        content += `---\n\n`;
      }
    }

    const fs = await import('fs/promises');
    const { ensureDir } = await import('../utils/helpers.js');
    await ensureDir(path.dirname(reportPath));
    await fs.writeFile(reportPath, content, 'utf-8');

    log.info(`Accessibility report generated: ${reportPath}`);

    return reportPath;
  }
}

export default AccessibilityChecker;
