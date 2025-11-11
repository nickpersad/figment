// Core types for the Figma-to-code workflow system

export interface FigmaNode {
  id: string;
  name: string;
  type: string;
  children?: FigmaNode[];
  visible?: boolean;
  locked?: boolean;
  absoluteBoundingBox?: BoundingBox;
  fills?: Paint[];
  strokes?: Paint[];
  strokeWeight?: number;
  effects?: Effect[];
  cornerRadius?: number;
  layoutMode?: 'NONE' | 'HORIZONTAL' | 'VERTICAL';
  primaryAxisSizingMode?: 'FIXED' | 'AUTO';
  counterAxisSizingMode?: 'FIXED' | 'AUTO';
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  itemSpacing?: number;
  layoutAlign?: string;
  layoutGrow?: number;
  constraints?: LayoutConstraint;
  characters?: string;
  style?: TypeStyle;
  opacity?: number;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Paint {
  type: string;
  visible?: boolean;
  opacity?: number;
  color?: RGBA;
  imageRef?: string;
}

export interface RGBA {
  r: number;
  g: number;
  b: number;
  a: number;
}

export interface Effect {
  type: string;
  visible?: boolean;
  radius?: number;
  color?: RGBA;
  offset?: { x: number; y: number };
  spread?: number;
  blendMode?: string;
}

export interface TypeStyle {
  fontFamily: string;
  fontPostScriptName?: string;
  fontSize: number;
  fontWeight: number;
  lineHeightPx?: number;
  letterSpacing?: number;
  textAlignHorizontal?: string;
  textAlignVertical?: string;
}

export interface LayoutConstraint {
  vertical: string;
  horizontal: string;
}

export interface DesignTokens {
  colors: Record<string, string>;
  spacing: Record<string, string>;
  typography: Record<string, TypographyToken>;
  shadows: Record<string, string>;
  borderRadius: Record<string, string>;
  breakpoints: Record<string, string>;
}

export interface TypographyToken {
  fontFamily: string;
  fontSize: string;
  fontWeight: number;
  lineHeight: string;
  letterSpacing?: string;
}

export interface ImplementationPlan {
  metadata: {
    figmaUrl: string;
    nodeId: string;
    nodeName: string;
    generatedAt: string;
    version: string;
  };
  overview: {
    description: string;
    complexity: 'simple' | 'moderate' | 'complex';
    estimatedEffort: string;
  };
  componentBreakdown: ComponentSpec[];
  designTokens: DesignTokens;
  stateManagement: StateSpec[];
  accessibility: AccessibilitySpec;
  responsive: ResponsiveSpec;
  animations: AnimationSpec[];
  edgeCases: EdgeCaseSpec[];
  checklist: ChecklistItem[];
}

export interface ComponentSpec {
  name: string;
  type: 'atomic' | 'molecule' | 'organism' | 'template' | 'page';
  description: string;
  props: PropSpec[];
  children?: ComponentSpec[];
  states: string[];
  figmaNodeId: string;
}

export interface PropSpec {
  name: string;
  type: string;
  required: boolean;
  defaultValue?: string;
  description: string;
}

export interface StateSpec {
  name: string;
  type: string;
  scope: 'local' | 'global';
  description: string;
}

export interface AccessibilitySpec {
  ariaLabels: Record<string, string>;
  keyboardNavigation: string[];
  screenReaderSupport: string[];
  colorContrast: ContrastCheck[];
  focusManagement: string[];
}

export interface ContrastCheck {
  foreground: string;
  background: string;
  ratio: number;
  passes: boolean;
  level: 'AA' | 'AAA';
}

export interface ResponsiveSpec {
  breakpoints: Record<string, number>;
  behaviors: ResponsiveBehavior[];
}

export interface ResponsiveBehavior {
  breakpoint: string;
  changes: string[];
}

export interface AnimationSpec {
  name: string;
  trigger: string;
  duration: string;
  easing: string;
  properties: string[];
}

export interface EdgeCaseSpec {
  scenario: string;
  handling: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ChecklistItem {
  category: string;
  item: string;
  completed: boolean;
  acceptanceCriteria: string[];
}

export interface VisualDiffResult {
  componentName: string;
  figmaNodeId: string;
  accuracy: number;
  passed: boolean;
  discrepancies: Discrepancy[];
  screenshots: {
    implementation: string;
    figma: string;
    diff: string;
  };
  timestamp: string;
}

export interface Discrepancy {
  type: 'layout' | 'color' | 'typography' | 'spacing' | 'state';
  severity: 'critical' | 'major' | 'minor';
  description: string;
  location: string;
  expected: string;
  actual: string;
}

export interface AccessibilityReport {
  componentName: string;
  wcagLevel: 'A' | 'AA' | 'AAA';
  passed: boolean;
  violations: AccessibilityViolation[];
  warnings: AccessibilityWarning[];
  timestamp: string;
}

export interface AccessibilityViolation {
  rule: string;
  impact: 'critical' | 'serious' | 'moderate' | 'minor';
  description: string;
  elements: string[];
  fix: string;
}

export interface AccessibilityWarning {
  rule: string;
  description: string;
  elements: string[];
  recommendation: string;
}

export interface PRReviewResult {
  prNumber: number;
  repository: string;
  passed: boolean;
  summary: string;
  checks: {
    designParity: CheckResult;
    accessibility: CheckResult;
    responsiveness: CheckResult;
    codeQuality: CheckResult;
    edgeCases: CheckResult;
  };
  comments: ReviewComment[];
  timestamp: string;
}

export interface CheckResult {
  passed: boolean;
  score: number;
  issues: Issue[];
}

export interface Issue {
  severity: 'critical' | 'major' | 'minor';
  description: string;
  file?: string;
  line?: number;
  suggestion: string;
}

export interface ReviewComment {
  file: string;
  line: number;
  body: string;
  severity: 'critical' | 'major' | 'minor';
}

export interface WorkflowConfig {
  figmaUrl: string;
  nodeId?: string;
  outputDir: string;
  techStack: {
    framework: 'react' | 'vue' | 'svelte';
    typescript: boolean;
    styling: 'tailwind' | 'css-modules' | 'styled-components';
    buildTool: 'vite' | 'nextjs' | 'webpack';
  };
  validation: {
    visualDiffThreshold: number;
    accessibilityLevel: 'A' | 'AA' | 'AAA';
    enableResponsiveTesting: boolean;
  };
  automation: {
    autoFix: boolean;
    maxFixIterations: number;
    createPR: boolean;
  };
}

export interface LogEntry {
  level: 'info' | 'warn' | 'error' | 'debug';
  message: string;
  timestamp: string;
  context?: Record<string, unknown>;
}
