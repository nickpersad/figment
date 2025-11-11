import { FigmaClient } from '../mcps/figma-client.js';
import { PlanGenerator } from '../generators/plan-generator.js';
import { ComponentGenerator } from '../generators/component-generator.js';
import { TokenExtractor } from '../generators/token-extractor.js';
import { WorkflowConfig, ImplementationPlan } from '../types/index.js';
import { writeJsonFile, ensureDir } from '../utils/helpers.js';
import log from '../utils/logger.js';
import path from 'path';
import fs from 'fs/promises';

/**
 * Generate-from-Figma Workflow
 * Main workflow orchestrator for generating code from Figma designs
 */
export class GenerateFromFigmaWorkflow {
  private figmaClient: FigmaClient;
  private planGenerator: PlanGenerator;

  constructor(figmaToken?: string) {
    this.figmaClient = new FigmaClient(figmaToken);
    this.planGenerator = new PlanGenerator(this.figmaClient);
  }

  /**
   * Execute the complete workflow
   */
  async execute(figmaUrl: string, config: Partial<WorkflowConfig> = {}): Promise<{
    plan: ImplementationPlan;
    generatedFiles: string[];
    planPath: string;
  }> {
    const workflowConfig: WorkflowConfig = {
      figmaUrl,
      nodeId: config.nodeId,
      outputDir: config.outputDir || './generated',
      techStack: {
        framework: 'react',
        typescript: true,
        styling: 'tailwind',
        buildTool: 'vite',
        ...config.techStack,
      },
      validation: {
        visualDiffThreshold: 0.95,
        accessibilityLevel: 'AA',
        enableResponsiveTesting: true,
        ...config.validation,
      },
      automation: {
        autoFix: false,
        maxFixIterations: 3,
        createPR: false,
        ...config.automation,
      },
    };

    log.workflow('generate-from-figma', 'started', {
      figmaUrl,
      outputDir: workflowConfig.outputDir,
    });

    try {
      // Step 1: Generate implementation plan
      log.info('Step 1: Generating implementation plan...');
      const plan = await this.planGenerator.generatePlan(figmaUrl, workflowConfig.nodeId);

      // Save plan to file
      const plansDir = path.join(workflowConfig.outputDir, '../docs/implementation-plans');
      await ensureDir(plansDir);
      const planPath = path.join(plansDir, `${plan.metadata.nodeName}-plan.json`);
      await writeJsonFile(planPath, plan);
      log.info(`Implementation plan saved: ${planPath}`);

      // Also save as markdown
      const planMdPath = path.join(plansDir, `${plan.metadata.nodeName}-plan.md`);
      await this.savePlanAsMarkdown(plan, planMdPath);
      log.info(`Implementation plan (markdown) saved: ${planMdPath}`);

      // Step 2: Generate design tokens
      log.info('Step 2: Extracting design tokens...');
      const tokenExtractor = new TokenExtractor(this.figmaClient);
      const { fileKey } = this.parseFigmaUrl(figmaUrl);
      const tokens = await tokenExtractor.extractTokens(fileKey, workflowConfig.nodeId);

      // Save tokens as CSS and Tailwind config
      const tokensDir = path.join(workflowConfig.outputDir, 'tokens');
      await ensureDir(tokensDir);

      const cssPath = path.join(tokensDir, 'tokens.css');
      await fs.writeFile(cssPath, tokenExtractor.generateCSSVariables(), 'utf-8');
      log.info(`CSS tokens saved: ${cssPath}`);

      const tailwindConfigPath = path.join(tokensDir, 'tailwind.config.ts');
      await fs.writeFile(tailwindConfigPath, tokenExtractor.generateTailwindConfig(), 'utf-8');
      log.info(`Tailwind config saved: ${tailwindConfigPath}`);

      // Step 3: Generate components
      log.info('Step 3: Generating components...');
      const componentGenerator = new ComponentGenerator(
        workflowConfig.outputDir,
        workflowConfig.techStack.styling
      );
      const generatedFiles = await componentGenerator.generateComponents(plan);

      log.workflow('generate-from-figma', 'completed', {
        filesGenerated: generatedFiles.length,
        componentCount: plan.componentBreakdown.length,
      });

      return {
        plan,
        generatedFiles,
        planPath,
      };
    } catch (error) {
      log.error('Workflow failed', error, { figmaUrl });
      throw error;
    }
  }

  /**
   * Save implementation plan as markdown
   */
  private async savePlanAsMarkdown(plan: ImplementationPlan, filePath: string): Promise<void> {
    let content = `# Implementation Plan: ${plan.metadata.nodeName}\n\n`;

    content += `## Metadata\n\n`;
    content += `- **Figma URL:** ${plan.metadata.figmaUrl}\n`;
    content += `- **Node ID:** ${plan.metadata.nodeId}\n`;
    content += `- **Generated:** ${plan.metadata.generatedAt}\n`;
    content += `- **Version:** ${plan.metadata.version}\n\n`;

    content += `## Overview\n\n`;
    content += `${plan.overview.description}\n\n`;
    content += `- **Complexity:** ${plan.overview.complexity}\n`;
    content += `- **Estimated Effort:** ${plan.overview.estimatedEffort}\n\n`;

    content += `## Component Breakdown\n\n`;
    for (const component of plan.componentBreakdown) {
      content += `### ${component.name} (${component.type})\n\n`;
      content += `${component.description}\n\n`;
      content += `**Figma Node:** ${component.figmaNodeId}\n\n`;

      if (component.props.length > 0) {
        content += `**Props:**\n\n`;
        for (const prop of component.props) {
          content += `- \`${prop.name}\` (${prop.type})${prop.required ? ' *required*' : ''}: ${prop.description}\n`;
        }
        content += `\n`;
      }

      if (component.states.length > 0) {
        content += `**States:** ${component.states.join(', ')}\n\n`;
      }
    }

    content += `## Design Tokens\n\n`;
    content += `- **Colors:** ${Object.keys(plan.designTokens.colors).length}\n`;
    content += `- **Typography:** ${Object.keys(plan.designTokens.typography).length}\n`;
    content += `- **Spacing:** ${Object.keys(plan.designTokens.spacing).length}\n`;
    content += `- **Shadows:** ${Object.keys(plan.designTokens.shadows).length}\n`;
    content += `- **Border Radius:** ${Object.keys(plan.designTokens.borderRadius).length}\n\n`;

    content += `## Accessibility Requirements\n\n`;
    content += `### Keyboard Navigation\n\n`;
    for (const nav of plan.accessibility.keyboardNavigation) {
      content += `- ${nav}\n`;
    }
    content += `\n`;

    content += `### Screen Reader Support\n\n`;
    for (const support of plan.accessibility.screenReaderSupport) {
      content += `- ${support}\n`;
    }
    content += `\n`;

    content += `## Responsive Behavior\n\n`;
    for (const behavior of plan.responsive.behaviors) {
      content += `### ${behavior.breakpoint}\n\n`;
      for (const change of behavior.changes) {
        content += `- ${change}\n`;
      }
      content += `\n`;
    }

    content += `## Edge Cases\n\n`;
    for (const edgeCase of plan.edgeCases) {
      content += `### ${edgeCase.scenario} (${edgeCase.priority})\n\n`;
      content += `${edgeCase.handling}\n\n`;
    }

    content += `## Implementation Checklist\n\n`;
    for (const item of plan.checklist) {
      const checkbox = item.completed ? '[x]' : '[ ]';
      content += `- ${checkbox} **${item.category}**: ${item.item}\n`;
      if (item.acceptanceCriteria.length > 0) {
        for (const criteria of item.acceptanceCriteria) {
          content += `  - ${criteria}\n`;
        }
      }
    }

    await fs.writeFile(filePath, content, 'utf-8');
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
}

export default GenerateFromFigmaWorkflow;
