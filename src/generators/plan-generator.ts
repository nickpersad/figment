import Anthropic from '@anthropic-ai/sdk';
import { FigmaClient } from '../mcps/figma-client.js';
import { TokenExtractor } from './token-extractor.js';
import {
  FigmaNode,
  ImplementationPlan,
  ComponentSpec,
  DesignTokens,
  PropSpec,
} from '../types/index.js';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import { toPascalCase, toCamelCase } from '../utils/helpers.js';

/**
 * Implementation Plan Generator
 * Creates comprehensive implementation plans from Figma designs using AI
 */
export class PlanGenerator {
  private figmaClient: FigmaClient;
  private tokenExtractor: TokenExtractor;
  private anthropic: Anthropic;

  constructor(figmaClient: FigmaClient) {
    this.figmaClient = figmaClient;
    this.tokenExtractor = new TokenExtractor(figmaClient);
    this.anthropic = new Anthropic({
      apiKey: config.anthropic.apiKey,
    });
  }

  /**
   * Generate implementation plan from Figma design
   */
  async generatePlan(figmaUrl: string, nodeId?: string): Promise<ImplementationPlan> {
    log.workflow('plan-generation', 'started', { figmaUrl, nodeId });

    try {
      // Parse Figma URL
      const { fileKey, nodeId: urlNodeId } = this.parseFigmaUrl(figmaUrl);
      const targetNodeId = nodeId || urlNodeId;

      // Fetch Figma data
      const node = await this.fetchFigmaNode(fileKey, targetNodeId);

      // Extract design tokens
      const tokens = await this.tokenExtractor.extractTokens(fileKey, targetNodeId);

      // Analyze component structure
      const componentBreakdown = await this.analyzeComponentStructure(node);

      // Generate plan using AI
      const plan = await this.generatePlanWithAI(node, componentBreakdown, tokens, figmaUrl, targetNodeId);

      log.workflow('plan-generation', 'completed', {
        componentCount: plan.componentBreakdown.length,
        complexity: plan.overview.complexity,
      });

      return plan;
    } catch (error) {
      log.error('Failed to generate implementation plan', error, { figmaUrl, nodeId });
      throw error;
    }
  }

  /**
   * Parse Figma URL to extract file key and node ID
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
   * Fetch Figma node
   */
  private async fetchFigmaNode(fileKey: string, nodeId?: string): Promise<FigmaNode> {
    if (nodeId) {
      return await this.figmaClient.getNode(fileKey, nodeId);
    }

    const file = await this.figmaClient.getFile(fileKey);
    return file.document;
  }

  /**
   * Analyze component structure
   */
  private async analyzeComponentStructure(node: FigmaNode): Promise<ComponentSpec[]> {
    const components: ComponentSpec[] = [];

    const analyzeNode = (currentNode: FigmaNode, depth: number = 0): ComponentSpec | null => {
      // Determine component type based on depth and structure
      const type = this.determineComponentType(currentNode, depth);

      // Extract props from node properties
      const props = this.extractProps(currentNode);

      // Extract states
      const states = this.extractStates(currentNode);

      const component: ComponentSpec = {
        name: toPascalCase(currentNode.name),
        type,
        description: `Component for ${currentNode.name}`,
        props,
        states,
        figmaNodeId: currentNode.id,
        children: [],
      };

      // Recursively analyze children
      if (currentNode.children && depth < 5) {
        for (const child of currentNode.children) {
          const childComponent = analyzeNode(child, depth + 1);
          if (childComponent) {
            component.children!.push(childComponent);
          }
        }
      }

      return component;
    };

    const rootComponent = analyzeNode(node);
    if (rootComponent) {
      components.push(rootComponent);
    }

    return components;
  }

  /**
   * Determine component type based on atomic design principles
   */
  private determineComponentType(
    node: FigmaNode,
    depth: number
  ): 'atomic' | 'molecule' | 'organism' | 'template' | 'page' {
    if (depth === 0) return 'page';
    if (depth === 1) return 'template';
    if (depth === 2) return 'organism';
    if (depth === 3) return 'molecule';
    return 'atomic';
  }

  /**
   * Extract props from Figma node
   */
  private extractProps(node: FigmaNode): PropSpec[] {
    const props: PropSpec[] = [];

    // Always add className prop
    props.push({
      name: 'className',
      type: 'string',
      required: false,
      defaultValue: '""',
      description: 'Additional CSS classes',
    });

    // Extract props based on node properties
    if (node.type === 'TEXT' && node.characters) {
      props.push({
        name: 'text',
        type: 'string',
        required: true,
        description: 'Text content',
      });
    }

    if (node.visible !== undefined) {
      props.push({
        name: 'visible',
        type: 'boolean',
        required: false,
        defaultValue: 'true',
        description: 'Visibility state',
      });
    }

    // Add onClick for interactive elements
    if (this.isInteractive(node)) {
      props.push({
        name: 'onClick',
        type: '() => void',
        required: false,
        description: 'Click handler',
      });
    }

    return props;
  }

  /**
   * Extract states from node
   */
  private extractStates(node: FigmaNode): string[] {
    const states = ['default'];

    if (this.isInteractive(node)) {
      states.push('hover', 'active', 'disabled');
    }

    if (node.type === 'TEXT') {
      states.push('focused');
    }

    return states;
  }

  /**
   * Check if node is interactive
   */
  private isInteractive(node: FigmaNode): boolean {
    const interactiveTypes = ['BUTTON', 'INPUT', 'CHECKBOX', 'RADIO'];
    return (
      interactiveTypes.includes(node.type) ||
      node.name.toLowerCase().includes('button') ||
      node.name.toLowerCase().includes('input') ||
      node.name.toLowerCase().includes('link')
    );
  }

  /**
   * Generate plan using AI
   */
  private async generatePlanWithAI(
    node: FigmaNode,
    componentBreakdown: ComponentSpec[],
    tokens: DesignTokens,
    figmaUrl: string,
    nodeId?: string
  ): Promise<ImplementationPlan> {
    log.info('Generating plan with AI', { nodeName: node.name });

    const prompt = this.buildPlanPrompt(node, componentBreakdown, tokens);

    try {
      const message = await this.anthropic.messages.create({
        model: config.anthropic.model,
        max_tokens: 4096,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
      });

      const responseText = message.content[0].type === 'text' ? message.content[0].text : '';

      // Parse AI response and construct plan
      const aiSuggestions = this.parseAISuggestions(responseText);

      const plan: ImplementationPlan = {
        metadata: {
          figmaUrl,
          nodeId: nodeId || node.id,
          nodeName: node.name,
          generatedAt: new Date().toISOString(),
          version: '1.0.0',
        },
        overview: {
          description: aiSuggestions.description || `Implementation for ${node.name}`,
          complexity: this.determineComplexity(componentBreakdown),
          estimatedEffort: this.estimateEffort(componentBreakdown),
        },
        componentBreakdown,
        designTokens: tokens,
        stateManagement: aiSuggestions.stateManagement || [],
        accessibility: aiSuggestions.accessibility || this.generateDefaultAccessibility(),
        responsive: aiSuggestions.responsive || this.generateDefaultResponsive(),
        animations: aiSuggestions.animations || [],
        edgeCases: aiSuggestions.edgeCases || this.generateDefaultEdgeCases(),
        checklist: aiSuggestions.checklist || this.generateDefaultChecklist(),
      };

      return plan;
    } catch (error) {
      log.error('Failed to generate plan with AI', error);
      // Fallback to basic plan without AI enhancements
      return this.generateBasicPlan(node, componentBreakdown, tokens, figmaUrl, nodeId);
    }
  }

  /**
   * Build prompt for AI plan generation
   */
  private buildPlanPrompt(
    node: FigmaNode,
    componentBreakdown: ComponentSpec[],
    tokens: DesignTokens
  ): string {
    return `You are an expert frontend developer analyzing a Figma design to create a comprehensive implementation plan.

**Figma Node Information:**
- Name: ${node.name}
- Type: ${node.type}
- Layout Mode: ${node.layoutMode || 'NONE'}
- Has Children: ${node.children ? 'Yes' : 'No'}

**Component Breakdown:**
${JSON.stringify(componentBreakdown, null, 2)}

**Design Tokens Extracted:**
- Colors: ${Object.keys(tokens.colors).length}
- Typography: ${Object.keys(tokens.typography).length}
- Spacing: ${Object.keys(tokens.spacing).length}

**Task:**
Provide a comprehensive analysis including:

1. **Description**: A clear description of the component and its purpose
2. **State Management**: What state is needed (local vs global)
3. **Accessibility**: ARIA labels, keyboard navigation, and screen reader support
4. **Responsive Behavior**: How the component should adapt across breakpoints
5. **Animations**: Any transitions or animations needed
6. **Edge Cases**: Loading states, errors, empty states, long content
7. **Checklist**: Acceptance criteria for implementation

Please provide your response in JSON format with the following structure:
{
  "description": "...",
  "stateManagement": [{"name": "...", "type": "...", "scope": "local|global", "description": "..."}],
  "accessibility": {
    "ariaLabels": {"element": "label"},
    "keyboardNavigation": ["key bindings"],
    "screenReaderSupport": ["announcements"],
    "colorContrast": [],
    "focusManagement": ["focus order"]
  },
  "responsive": {
    "breakpoints": {"mobile": 640, "tablet": 768, "desktop": 1024},
    "behaviors": [{"breakpoint": "mobile", "changes": ["..."]}]
  },
  "animations": [{"name": "...", "trigger": "...", "duration": "...", "easing": "...", "properties": ["..."]}],
  "edgeCases": [{"scenario": "...", "handling": "...", "priority": "high|medium|low"}],
  "checklist": [{"category": "...", "item": "...", "completed": false, "acceptanceCriteria": ["..."]}]
}`;
  }

  /**
   * Parse AI suggestions from response
   */
  private parseAISuggestions(response: string): any {
    try {
      // Extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (error) {
      log.warn('Failed to parse AI suggestions, using defaults', error);
    }
    return {};
  }

  /**
   * Determine complexity based on component breakdown
   */
  private determineComplexity(components: ComponentSpec[]): 'simple' | 'moderate' | 'complex' {
    const totalComponents = this.countComponents(components);
    if (totalComponents <= 3) return 'simple';
    if (totalComponents <= 10) return 'moderate';
    return 'complex';
  }

  /**
   * Count total components including nested
   */
  private countComponents(components: ComponentSpec[]): number {
    let count = components.length;
    for (const component of components) {
      if (component.children) {
        count += this.countComponents(component.children);
      }
    }
    return count;
  }

  /**
   * Estimate effort based on complexity
   */
  private estimateEffort(components: ComponentSpec[]): string {
    const complexity = this.determineComplexity(components);
    switch (complexity) {
      case 'simple':
        return '1-2 hours';
      case 'moderate':
        return '4-8 hours';
      case 'complex':
        return '1-3 days';
    }
  }

  /**
   * Generate default accessibility spec
   */
  private generateDefaultAccessibility(): any {
    return {
      ariaLabels: {},
      keyboardNavigation: ['Tab navigation', 'Enter to activate'],
      screenReaderSupport: ['Announce component state', 'Announce errors'],
      colorContrast: [],
      focusManagement: ['Visible focus indicators', 'Logical focus order'],
    };
  }

  /**
   * Generate default responsive spec
   */
  private generateDefaultResponsive(): any {
    return {
      breakpoints: {
        mobile: 640,
        tablet: 768,
        desktop: 1024,
      },
      behaviors: [
        {
          breakpoint: 'mobile',
          changes: ['Stack elements vertically', 'Adjust spacing'],
        },
        {
          breakpoint: 'tablet',
          changes: ['Adjust layout', 'Optimize spacing'],
        },
      ],
    };
  }

  /**
   * Generate default edge cases
   */
  private generateDefaultEdgeCases(): any[] {
    return [
      {
        scenario: 'Loading state',
        handling: 'Show skeleton or spinner',
        priority: 'high',
      },
      {
        scenario: 'Error state',
        handling: 'Display error message with retry option',
        priority: 'high',
      },
      {
        scenario: 'Empty state',
        handling: 'Show empty state message',
        priority: 'medium',
      },
      {
        scenario: 'Long content',
        handling: 'Truncate with ellipsis or scroll',
        priority: 'medium',
      },
    ];
  }

  /**
   * Generate default checklist
   */
  private generateDefaultChecklist(): any[] {
    return [
      {
        category: 'Implementation',
        item: 'Component structure matches design',
        completed: false,
        acceptanceCriteria: ['All elements present', 'Correct hierarchy'],
      },
      {
        category: 'Styling',
        item: 'Visual appearance matches Figma',
        completed: false,
        acceptanceCriteria: ['Colors match', 'Spacing correct', 'Typography accurate'],
      },
      {
        category: 'Accessibility',
        item: 'WCAG 2.1 AA compliance',
        completed: false,
        acceptanceCriteria: ['Keyboard accessible', 'Screen reader friendly', 'Color contrast passes'],
      },
      {
        category: 'Responsiveness',
        item: 'Works across all breakpoints',
        completed: false,
        acceptanceCriteria: ['Mobile friendly', 'Tablet optimized', 'Desktop layout correct'],
      },
    ];
  }

  /**
   * Generate basic plan without AI
   */
  private generateBasicPlan(
    node: FigmaNode,
    componentBreakdown: ComponentSpec[],
    tokens: DesignTokens,
    figmaUrl: string,
    nodeId?: string
  ): ImplementationPlan {
    return {
      metadata: {
        figmaUrl,
        nodeId: nodeId || node.id,
        nodeName: node.name,
        generatedAt: new Date().toISOString(),
        version: '1.0.0',
      },
      overview: {
        description: `Implementation for ${node.name}`,
        complexity: this.determineComplexity(componentBreakdown),
        estimatedEffort: this.estimateEffort(componentBreakdown),
      },
      componentBreakdown,
      designTokens: tokens,
      stateManagement: [],
      accessibility: this.generateDefaultAccessibility(),
      responsive: this.generateDefaultResponsive(),
      animations: [],
      edgeCases: this.generateDefaultEdgeCases(),
      checklist: this.generateDefaultChecklist(),
    };
  }
}

export default PlanGenerator;
