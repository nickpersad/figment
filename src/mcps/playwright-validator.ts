import { chromium, firefox, webkit, Browser, Page, devices } from '@playwright/test';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';
import axios from 'axios';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import { VisualDiffResult, Discrepancy } from '../types/index.js';
import { ensureDir } from '../utils/helpers.js';

/**
 * Playwright MCP Validator
 * Handles visual regression testing and screenshot comparison
 */
export class PlaywrightValidator {
  private browsers: Map<string, Browser> = new Map();

  constructor() {
    log.info('Playwright validator initialized');
  }

  /**
   * Initialize browsers
   */
  async initialize(): Promise<void> {
    log.info('Initializing browsers', { browsers: config.playwright.browsers });

    try {
      for (const browserName of config.playwright.browsers) {
        let browser: Browser;
        switch (browserName) {
          case 'chromium':
            browser = await chromium.launch();
            break;
          case 'firefox':
            browser = await firefox.launch();
            break;
          case 'webkit':
            browser = await webkit.launch();
            break;
          default:
            log.warn(`Unknown browser: ${browserName}, skipping`);
            continue;
        }
        this.browsers.set(browserName, browser);
      }

      log.info('Browsers initialized successfully', {
        count: this.browsers.size,
      });
    } catch (error) {
      log.error('Failed to initialize browsers', error);
      throw error;
    }
  }

  /**
   * Close all browsers
   */
  async cleanup(): Promise<void> {
    log.info('Cleaning up browsers');

    for (const [name, browser] of this.browsers.entries()) {
      await browser.close();
      log.debug(`Closed browser: ${name}`);
    }

    this.browsers.clear();
  }

  /**
   * Capture screenshot of a component
   */
  async captureComponentScreenshot(
    url: string,
    selector: string,
    options: {
      browserName?: string;
      viewport?: { width: number; height: number };
      outputPath: string;
    }
  ): Promise<string> {
    const { browserName = 'chromium', viewport, outputPath } = options;

    log.info('Capturing component screenshot', { url, selector, browserName });

    const browser = this.browsers.get(browserName);
    if (!browser) {
      throw new Error(`Browser ${browserName} not initialized`);
    }

    const context = await browser.newContext({
      viewport: viewport || { width: 1280, height: 720 },
    });

    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });

      // Wait for the selector to be visible
      await page.waitForSelector(selector, { state: 'visible', timeout: 10000 });

      // Take screenshot of the element
      const element = await page.locator(selector);
      await ensureDir(path.dirname(outputPath));
      await element.screenshot({ path: outputPath });

      log.info('Screenshot captured successfully', { outputPath });
      return outputPath;
    } catch (error) {
      log.error('Failed to capture screenshot', error, { url, selector });
      throw error;
    } finally {
      await context.close();
    }
  }

  /**
   * Capture full page screenshot
   */
  async capturePageScreenshot(
    url: string,
    options: {
      browserName?: string;
      viewport?: { width: number; height: number };
      outputPath: string;
      fullPage?: boolean;
    }
  ): Promise<string> {
    const { browserName = 'chromium', viewport, outputPath, fullPage = false } = options;

    log.info('Capturing page screenshot', { url, browserName, fullPage });

    const browser = this.browsers.get(browserName);
    if (!browser) {
      throw new Error(`Browser ${browserName} not initialized`);
    }

    const context = await browser.newContext({
      viewport: viewport || { width: 1280, height: 720 },
    });

    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: 'networkidle' });

      await ensureDir(path.dirname(outputPath));
      await page.screenshot({ path: outputPath, fullPage });

      log.info('Screenshot captured successfully', { outputPath });
      return outputPath;
    } catch (error) {
      log.error('Failed to capture screenshot', error, { url });
      throw error;
    } finally {
      await context.close();
    }
  }

  /**
   * Compare two screenshots and generate diff
   */
  async compareScreenshots(
    image1Path: string,
    image2Path: string,
    options: {
      threshold?: number;
      outputDiffPath?: string;
    } = {}
  ): Promise<{ match: number; totalPixels: number; diffPixels: number }> {
    const { threshold = 0.1, outputDiffPath } = options;

    log.info('Comparing screenshots', { image1Path, image2Path, threshold });

    try {
      // Read images
      const img1Data = await fs.readFile(image1Path);
      const img2Data = await fs.readFile(image2Path);

      const img1 = PNG.sync.read(img1Data);
      const img2 = PNG.sync.read(img2Data);

      // Ensure images are the same size
      const { width, height } = img1;
      if (width !== img2.width || height !== img2.height) {
        throw new Error(
          `Image dimensions don't match: ${width}x${height} vs ${img2.width}x${img2.height}`
        );
      }

      // Create diff image
      const diff = new PNG({ width, height });

      // Compare images
      const diffPixels = pixelmatch(img1.data, img2.data, diff.data, width, height, {
        threshold,
        includeAA: true,
      });

      const totalPixels = width * height;
      const match = 1 - diffPixels / totalPixels;

      // Save diff image if path provided
      if (outputDiffPath) {
        await ensureDir(path.dirname(outputDiffPath));
        await fs.writeFile(outputDiffPath, PNG.sync.write(diff));
        log.info('Diff image saved', { outputDiffPath });
      }

      log.info('Screenshot comparison complete', {
        match: (match * 100).toFixed(2) + '%',
        diffPixels,
        totalPixels,
      });

      return { match, totalPixels, diffPixels };
    } catch (error) {
      log.error('Failed to compare screenshots', error, { image1Path, image2Path });
      throw error;
    }
  }

  /**
   * Validate implementation against Figma design
   */
  async validateImplementation(
    implementationUrl: string,
    figmaImageUrl: string,
    componentName: string,
    figmaNodeId: string,
    options: {
      selector?: string;
      viewport?: { width: number; height: number };
      threshold?: number;
    } = {}
  ): Promise<VisualDiffResult> {
    const { selector = 'body', viewport, threshold = config.validation.visualDiffThreshold } = options;

    log.workflow('visual-validation', 'started', { componentName, figmaNodeId });

    try {
      const timestamp = new Date().toISOString();
      const reportsDir = path.join(config.output.reportsDir, 'visual-diffs', componentName);
      await ensureDir(reportsDir);

      // Capture implementation screenshot
      const implScreenshotPath = path.join(reportsDir, `${componentName}-implementation.png`);
      await this.captureComponentScreenshot(implementationUrl, selector, {
        viewport,
        outputPath: implScreenshotPath,
      });

      // Download Figma image
      const figmaScreenshotPath = path.join(reportsDir, `${componentName}-figma.png`);
      await this.downloadImage(figmaImageUrl, figmaScreenshotPath);

      // Compare screenshots
      const diffPath = path.join(reportsDir, `${componentName}-diff.png`);
      const comparison = await this.compareScreenshots(implScreenshotPath, figmaScreenshotPath, {
        threshold: 0.1,
        outputDiffPath: diffPath,
      });

      const accuracy = comparison.match;
      const passed = accuracy >= threshold;

      // Analyze discrepancies
      const discrepancies = await this.analyzeDiscrepancies(
        implScreenshotPath,
        figmaScreenshotPath,
        comparison
      );

      const result: VisualDiffResult = {
        componentName,
        figmaNodeId,
        accuracy,
        passed,
        discrepancies,
        screenshots: {
          implementation: implScreenshotPath,
          figma: figmaScreenshotPath,
          diff: diffPath,
        },
        timestamp,
      };

      log.workflow('visual-validation', passed ? 'completed' : 'failed', {
        componentName,
        accuracy: (accuracy * 100).toFixed(2) + '%',
      });

      return result;
    } catch (error) {
      log.error('Visual validation failed', error, { componentName, figmaNodeId });
      throw error;
    }
  }

  /**
   * Download image from URL
   */
  private async downloadImage(url: string, outputPath: string): Promise<void> {
    const response = await axios.get(url, { responseType: 'arraybuffer' });
    await ensureDir(path.dirname(outputPath));
    await fs.writeFile(outputPath, response.data);
  }

  /**
   * Analyze discrepancies between screenshots
   */
  private async analyzeDiscrepancies(
    image1Path: string,
    image2Path: string,
    comparison: { match: number; diffPixels: number }
  ): Promise<Discrepancy[]> {
    const discrepancies: Discrepancy[] = [];

    // This is a simplified analysis. In a real implementation,
    // you would use computer vision techniques to identify specific issues
    if (comparison.diffPixels > 0) {
      const severity = comparison.match > 0.9 ? 'minor' : comparison.match > 0.8 ? 'major' : 'critical';

      discrepancies.push({
        type: 'layout',
        severity,
        description: `${comparison.diffPixels} pixels differ between implementation and design`,
        location: 'Component',
        expected: 'Match Figma design',
        actual: `${(comparison.match * 100).toFixed(2)}% match`,
      });
    }

    return discrepancies;
  }

  /**
   * Test responsive behavior across viewports
   */
  async testResponsive(
    url: string,
    viewports: Array<{ name: string; width: number; height: number }>,
    options: {
      selector?: string;
      outputDir: string;
    }
  ): Promise<Record<string, string>> {
    const { selector = 'body', outputDir } = options;

    log.info('Testing responsive behavior', { url, viewports: viewports.length });

    const screenshots: Record<string, string> = {};

    for (const viewport of viewports) {
      const outputPath = path.join(outputDir, `${viewport.name}.png`);
      await this.captureComponentScreenshot(url, selector, {
        viewport: { width: viewport.width, height: viewport.height },
        outputPath,
      });
      screenshots[viewport.name] = outputPath;
    }

    log.info('Responsive testing complete', { screenshotCount: Object.keys(screenshots).length });

    return screenshots;
  }
}

export default PlaywrightValidator;
