#!/usr/bin/env node

import { Command } from 'commander';
import chalk from 'chalk';
import { GenerateFromFigmaWorkflow } from './workflows/generate-from-figma.js';
import { ValidateImplementationWorkflow } from './workflows/validate-implementation.js';
import { AutoFixWorkflow } from './workflows/auto-fix.js';
import { PlanGenerator } from './generators/plan-generator.js';
import { FigmaClient } from './mcps/figma-client.js';
import log from './utils/logger.js';
import { writeJsonFile } from './utils/helpers.js';
import path from 'path';

const program = new Command();

program
  .name('figma-to-code')
  .description('Automated Figma-to-code workflow with AI-powered validation')
  .version('1.0.0');

/**
 * Plan command - Generate implementation plan from Figma
 */
program
  .command('plan')
  .description('Generate implementation plan from Figma design')
  .requiredOption('--figma-url <url>', 'Figma file or node URL')
  .option('--output <path>', 'Output directory', './docs/implementation-plans')
  .action(async (options) => {
    console.log(chalk.blue.bold('🎨 Generating Implementation Plan...\n'));

    try {
      const figmaClient = new FigmaClient();
      const planGenerator = new PlanGenerator(figmaClient);

      const plan = await planGenerator.generatePlan(options.figmaUrl);

      const outputPath = path.join(options.output, `${plan.metadata.nodeName}-plan.json`);
      await writeJsonFile(outputPath, plan);

      console.log(chalk.green('✅ Implementation plan generated successfully!\n'));
      console.log(chalk.gray(`📄 Plan saved to: ${outputPath}`));
      console.log(chalk.gray(`📊 Components: ${plan.componentBreakdown.length}`));
      console.log(chalk.gray(`🎯 Complexity: ${plan.overview.complexity}`));
      console.log(chalk.gray(`⏱️  Estimated effort: ${plan.overview.estimatedEffort}`));
    } catch (error) {
      console.error(chalk.red('❌ Failed to generate plan:'), error);
      process.exit(1);
    }
  });

/**
 * Generate command - Generate code from plan
 */
program
  .command('generate')
  .description('Generate React components from implementation plan')
  .requiredOption('--plan <path>', 'Path to implementation plan JSON file')
  .option('--output <path>', 'Output directory', './generated')
  .option('--styling <framework>', 'Styling framework (tailwind|css-modules)', 'tailwind')
  .action(async (options) => {
    console.log(chalk.blue.bold('⚡ Generating Components...\n'));

    try {
      // For this command, we'd load the plan and use ComponentGenerator
      // This is simplified since the full workflow is in 'workflow' command
      console.log(chalk.yellow('Use the "workflow" command for complete generation from Figma URL'));
    } catch (error) {
      console.error(chalk.red('❌ Failed to generate components:'), error);
      process.exit(1);
    }
  });

/**
 * Validate command - Validate implementation
 */
program
  .command('validate')
  .description('Validate implementation against Figma design')
  .requiredOption('--plan <path>', 'Path to implementation plan JSON file')
  .requiredOption('--url <url>', 'URL of the implementation to validate')
  .option('--skip-visual', 'Skip visual diff validation')
  .option('--skip-accessibility', 'Skip accessibility checks')
  .option('--skip-responsive', 'Skip responsive testing')
  .action(async (options) => {
    console.log(chalk.blue.bold('🔍 Validating Implementation...\n'));

    try {
      const workflow = new ValidateImplementationWorkflow();

      const result = await workflow.execute(options.plan, options.url, {
        skipVisualDiff: options.skipVisual,
        skipAccessibility: options.skipAccessibility,
        skipResponsive: options.skipResponsive,
      });

      console.log(chalk.green('\n✅ Validation complete!\n'));
      console.log(chalk.gray(`📊 Total checks: ${result.summary.totalChecks}`));
      console.log(chalk.green(`✅ Passed: ${result.summary.passed}`));
      console.log(chalk.red(`❌ Failed: ${result.summary.failed}`));
      console.log(chalk.gray(`📈 Success rate: ${((result.summary.passed / result.summary.totalChecks) * 100).toFixed(1)}%`));

      if (!result.passed) {
        process.exit(1);
      }
    } catch (error) {
      console.error(chalk.red('❌ Validation failed:'), error);
      process.exit(1);
    }
  });

/**
 * Workflow command - Run complete workflow
 */
program
  .command('workflow')
  .description('Run complete Figma-to-code workflow')
  .requiredOption('--figma-url <url>', 'Figma file or node URL')
  .option('--output <path>', 'Output directory', './generated')
  .option('--styling <framework>', 'Styling framework (tailwind|css-modules)', 'tailwind')
  .option('--skip-validation', 'Skip validation after generation')
  .action(async (options) => {
    console.log(chalk.blue.bold('🚀 Starting Figma-to-Code Workflow...\n'));

    try {
      // Step 1: Generate code from Figma
      console.log(chalk.cyan('📝 Step 1: Generating code from Figma...'));
      const generateWorkflow = new GenerateFromFigmaWorkflow();

      const { plan, generatedFiles, planPath } = await generateWorkflow.execute(options.figmaUrl, {
        outputDir: options.output,
        techStack: {
          framework: 'react',
          typescript: true,
          styling: options.styling,
          buildTool: 'vite',
        },
      });

      console.log(chalk.green(`✅ Generated ${generatedFiles.length} files\n`));

      // Step 2: Validate (if not skipped)
      if (!options.skipValidation) {
        console.log(chalk.cyan('🔍 Step 2: Validating implementation...'));
        console.log(chalk.yellow('Note: Validation requires a running dev server'));
        console.log(chalk.gray('You can run validation separately with: npm run validate\n'));
      }

      console.log(chalk.green.bold('✨ Workflow completed successfully!\n'));
      console.log(chalk.gray('📁 Generated files in:'), options.output);
      console.log(chalk.gray('📋 Implementation plan:'), planPath);
      console.log(chalk.gray('\n💡 Next steps:'));
      console.log(chalk.gray('  1. Review generated components'));
      console.log(chalk.gray('  2. Start dev server'));
      console.log(chalk.gray('  3. Run validation: npm run validate -- --plan <plan-path> --url <dev-url>'));
    } catch (error) {
      console.error(chalk.red('❌ Workflow failed:'), error);
      process.exit(1);
    }
  });

/**
 * Auto-fix command - Automatically fix validation issues
 */
program
  .command('auto-fix')
  .description('Automatically fix validation issues')
  .requiredOption('--validation <path>', 'Path to validation result JSON file')
  .requiredOption('--components <path>', 'Path to components directory')
  .option('--max-iterations <number>', 'Maximum fix iterations', '3')
  .action(async (options) => {
    console.log(chalk.blue.bold('🔧 Running Auto-Fix...\n'));

    try {
      const fs = await import('fs/promises');
      const validationResult = JSON.parse(await fs.readFile(options.validation, 'utf-8'));

      const workflow = new AutoFixWorkflow(parseInt(options.maxIterations));
      const result = await workflow.execute(validationResult, options.components);

      console.log(chalk.green('\n✅ Auto-fix complete!\n'));
      console.log(chalk.gray(`🔧 Fixes applied: ${result.fixesApplied}`));
      console.log(chalk.gray(`🔄 Iterations: ${result.iterations}`));

      if (result.success) {
        console.log(chalk.green('\n💡 Re-run validation to verify fixes'));
      } else {
        console.log(chalk.yellow('\n⚠️  Some issues may require manual intervention'));
      }
    } catch (error) {
      console.error(chalk.red('❌ Auto-fix failed:'), error);
      process.exit(1);
    }
  });

// Parse command line arguments
program.parse();
