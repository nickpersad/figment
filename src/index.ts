/**
 * Figma-to-Code Workflow
 * Main entry point for programmatic usage
 */

// MCP Clients
export { FigmaClient } from './mcps/figma-client.js';
export { PlaywrightValidator } from './mcps/playwright-validator.js';
export { GitHubIntegration } from './mcps/github-integration.js';

// Generators
export { PlanGenerator } from './generators/plan-generator.js';
export { ComponentGenerator } from './generators/component-generator.js';
export { TokenExtractor } from './generators/token-extractor.js';

// Validators
export { VisualDiffValidator } from './validators/visual-diff.js';
export { AccessibilityChecker } from './validators/accessibility-checker.js';
export { ResponsiveTester } from './validators/responsive-tester.js';

// Workflows
export { GenerateFromFigmaWorkflow } from './workflows/generate-from-figma.js';
export { ValidateImplementationWorkflow } from './workflows/validate-implementation.js';
export { AutoFixWorkflow } from './workflows/auto-fix.js';

// Types
export type {
  FigmaNode,
  DesignTokens,
  ImplementationPlan,
  ComponentSpec,
  VisualDiffResult,
  AccessibilityReport,
  PRReviewResult,
  WorkflowConfig,
} from './types/index.js';

// Utilities
export { config } from './utils/config.js';
export { log } from './utils/logger.js';
export * as helpers from './utils/helpers.js';
