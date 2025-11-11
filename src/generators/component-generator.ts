import fs from 'fs/promises';
import path from 'path';
import { ImplementationPlan, ComponentSpec, PropSpec } from '../types/index.js';
import { ensureDir, toPascalCase, toCamelCase } from '../utils/helpers.js';
import log from '../utils/logger.js';

/**
 * Component Generator
 * Generates React/TypeScript components from implementation plans
 */
export class ComponentGenerator {
  private outputDir: string;
  private stylingFramework: 'tailwind' | 'css-modules' | 'styled-components';

  constructor(outputDir: string, stylingFramework: 'tailwind' | 'css-modules' | 'styled-components' = 'tailwind') {
    this.outputDir = outputDir;
    this.stylingFramework = stylingFramework;
  }

  /**
   * Generate all components from implementation plan
   */
  async generateComponents(plan: ImplementationPlan): Promise<string[]> {
    log.workflow('component-generation', 'started', {
      componentCount: plan.componentBreakdown.length,
    });

    const generatedFiles: string[] = [];

    try {
      // Generate design tokens file
      const tokensFile = await this.generateTokensFile(plan);
      generatedFiles.push(tokensFile);

      // Generate each component
      for (const component of plan.componentBreakdown) {
        const files = await this.generateComponent(component, plan);
        generatedFiles.push(...files);
      }

      // Generate index file
      const indexFile = await this.generateIndexFile(plan.componentBreakdown);
      generatedFiles.push(indexFile);

      log.workflow('component-generation', 'completed', {
        filesGenerated: generatedFiles.length,
      });

      return generatedFiles;
    } catch (error) {
      log.error('Failed to generate components', error);
      throw error;
    }
  }

  /**
   * Generate a single component
   */
  private async generateComponent(component: ComponentSpec, plan: ImplementationPlan): Promise<string[]> {
    const files: string[] = [];
    const componentDir = path.join(this.outputDir, 'components', component.name);
    await ensureDir(componentDir);

    // Generate component file
    const componentFile = await this.generateComponentFile(component, componentDir);
    files.push(componentFile);

    // Generate styles if using CSS modules
    if (this.stylingFramework === 'css-modules') {
      const stylesFile = await this.generateStylesFile(component, componentDir, plan);
      files.push(stylesFile);
    }

    // Generate Storybook story
    const storyFile = await this.generateStoryFile(component, componentDir);
    files.push(storyFile);

    // Generate test file
    const testFile = await this.generateTestFile(component, componentDir);
    files.push(testFile);

    // Recursively generate child components
    if (component.children) {
      for (const child of component.children) {
        const childFiles = await this.generateComponent(child, plan);
        files.push(...childFiles);
      }
    }

    return files;
  }

  /**
   * Generate component TypeScript file
   */
  private async generateComponentFile(component: ComponentSpec, componentDir: string): Promise<string> {
    const componentName = toPascalCase(component.name);
    const fileName = `${componentName}.tsx`;
    const filePath = path.join(componentDir, fileName);

    const propsInterface = this.generatePropsInterface(component);
    const componentBody = this.generateComponentBody(component);

    const content = `import React from 'react';
${this.stylingFramework === 'css-modules' ? `import styles from './${componentName}.module.css';` : ''}

${propsInterface}

/**
 * ${component.description}
 *
 * @component
 * Figma Node ID: ${component.figmaNodeId}
 */
export const ${componentName}: React.FC<${componentName}Props> = ({
${component.props.map((prop) => `  ${prop.name}${prop.defaultValue ? ` = ${prop.defaultValue}` : ''}`).join(',\n')}
}) => {
${componentBody}
};

export default ${componentName};
`;

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated component file: ${filePath}`);

    return filePath;
  }

  /**
   * Generate props interface
   */
  private generatePropsInterface(component: ComponentSpec): string {
    const componentName = toPascalCase(component.name);

    let interfaceStr = `export interface ${componentName}Props {\n`;

    for (const prop of component.props) {
      // Add JSDoc comment
      interfaceStr += `  /** ${prop.description} */\n`;
      interfaceStr += `  ${prop.name}${prop.required ? '' : '?'}: ${prop.type};\n`;
    }

    // Add children prop if component has children
    if (component.children && component.children.length > 0) {
      interfaceStr += `  /** Child components */\n`;
      interfaceStr += `  children?: React.ReactNode;\n`;
    }

    interfaceStr += `}\n`;

    return interfaceStr;
  }

  /**
   * Generate component body
   */
  private generateComponentBody(component: ComponentSpec): string {
    const componentName = toPascalCase(component.name);

    let body = '';

    // Add state hooks if needed
    const hasInteractiveStates = component.states.some((s) => ['hover', 'active', 'focused'].includes(s));
    if (hasInteractiveStates) {
      body += `  const [isHovered, setIsHovered] = React.useState(false);\n`;
      body += `  const [isFocused, setIsFocused] = React.useState(false);\n\n`;
    }

    // Generate className logic
    body += `  const componentClasses = [\n`;
    if (this.stylingFramework === 'css-modules') {
      body += `    styles.${toCamelCase(componentName)},\n`;
    } else if (this.stylingFramework === 'tailwind') {
      body += `    '${this.generateTailwindClasses(component)}',\n`;
    }
    body += `    className,\n`;
    if (hasInteractiveStates) {
      body += `    isHovered && '${this.stylingFramework === 'css-modules' ? 'styles.hovered' : 'hover:opacity-80'}',\n`;
    }
    body += `  ].filter(Boolean).join(' ');\n\n`;

    // Generate JSX
    body += `  return (\n`;
    body += `    <div\n`;
    body += `      className={componentClasses}\n`;

    if (hasInteractiveStates) {
      body += `      onMouseEnter={() => setIsHovered(true)}\n`;
      body += `      onMouseLeave={() => setIsHovered(false)}\n`;
      body += `      onFocus={() => setIsFocused(true)}\n`;
      body += `      onBlur={() => setIsFocused(false)}\n`;
    }

    const hasOnClick = component.props.some((p) => p.name === 'onClick');
    if (hasOnClick) {
      body += `      onClick={onClick}\n`;
    }

    body += `      role="${this.determineRole(component)}"\n`;
    body += `      aria-label="${component.name}"\n`;

    const hasVisible = component.props.some((p) => p.name === 'visible');
    if (hasVisible) {
      body += `      style={{ display: visible ? 'block' : 'none' }}\n`;
    }

    body += `    >\n`;

    // Add text content if it's a text component
    const hasText = component.props.some((p) => p.name === 'text');
    if (hasText) {
      body += `      {text}\n`;
    }

    // Add children
    if (component.children && component.children.length > 0) {
      body += `      {children}\n`;
    }

    body += `    </div>\n`;
    body += `  );\n`;

    return body;
  }

  /**
   * Generate Tailwind classes
   */
  private generateTailwindClasses(component: ComponentSpec): string {
    const classes: string[] = [];

    // Add basic layout classes
    classes.push('flex', 'flex-col');

    // Add spacing
    classes.push('p-4', 'gap-2');

    // Add base styling
    classes.push('rounded-md', 'bg-white', 'shadow-sm');

    // Add interactive classes if needed
    const hasInteractiveStates = component.states.some((s) => ['hover', 'active'].includes(s));
    if (hasInteractiveStates) {
      classes.push('cursor-pointer', 'transition-all', 'hover:shadow-md');
    }

    return classes.join(' ');
  }

  /**
   * Determine ARIA role
   */
  private determineRole(component: ComponentSpec): string {
    const name = component.name.toLowerCase();

    if (name.includes('button')) return 'button';
    if (name.includes('link')) return 'link';
    if (name.includes('input')) return 'textbox';
    if (name.includes('checkbox')) return 'checkbox';
    if (name.includes('radio')) return 'radio';
    if (name.includes('navigation') || name.includes('nav')) return 'navigation';
    if (name.includes('header')) return 'banner';
    if (name.includes('footer')) return 'contentinfo';
    if (name.includes('main')) return 'main';

    return 'presentation';
  }

  /**
   * Generate CSS modules file
   */
  private async generateStylesFile(
    component: ComponentSpec,
    componentDir: string,
    plan: ImplementationPlan
  ): Promise<string> {
    const componentName = toPascalCase(component.name);
    const fileName = `${componentName}.module.css`;
    const filePath = path.join(componentDir, fileName);

    let content = `.${toCamelCase(componentName)} {\n`;
    content += `  display: flex;\n`;
    content += `  flex-direction: column;\n`;
    content += `  gap: var(--spacing-4, 1rem);\n`;
    content += `  padding: var(--spacing-4, 1rem);\n`;
    content += `  border-radius: var(--radius-${component.name}, 0.5rem);\n`;
    content += `  background-color: var(--color-background, white);\n`;
    content += `}\n\n`;

    // Add hover state if needed
    if (component.states.includes('hover')) {
      content += `.${toCamelCase(componentName)}:hover {\n`;
      content += `  opacity: 0.8;\n`;
      content += `  transition: opacity 0.2s ease;\n`;
      content += `}\n\n`;
    }

    // Add disabled state if needed
    if (component.states.includes('disabled')) {
      content += `.${toCamelCase(componentName)}:disabled {\n`;
      content += `  opacity: 0.5;\n`;
      content += `  cursor: not-allowed;\n`;
      content += `}\n\n`;
    }

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated styles file: ${filePath}`);

    return filePath;
  }

  /**
   * Generate Storybook story
   */
  private async generateStoryFile(component: ComponentSpec, componentDir: string): Promise<string> {
    const componentName = toPascalCase(component.name);
    const fileName = `${componentName}.stories.tsx`;
    const filePath = path.join(componentDir, fileName);

    const content = `import type { Meta, StoryObj } from '@storybook/react';
import { ${componentName} } from './${componentName}';

const meta = {
  title: 'Components/${componentName}',
  component: ${componentName},
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
${component.props
  .filter((p) => p.name !== 'className')
  .map((prop) => `    ${prop.name}: { control: '${this.getStoryControlType(prop.type)}' }`)
  .join(',\n')}
  },
} satisfies Meta<typeof ${componentName}>;

export default meta;
type Story = StoryObj<typeof meta>;

// Default story
export const Default: Story = {
  args: {
${component.props
  .filter((p) => p.required || p.defaultValue)
  .map((prop) => `    ${prop.name}: ${this.getDefaultStoryValue(prop)}`)
  .join(',\n')}
  },
};

${component.states
  .filter((state) => state !== 'default')
  .map((state) => {
    const stateName = toPascalCase(state);
    return `
// ${stateName} state
export const ${stateName}: Story = {
  args: {
    ...Default.args,
    // Add state-specific props here
  },
};`;
  })
  .join('\n')}
`;

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated story file: ${filePath}`);

    return filePath;
  }

  /**
   * Get Storybook control type
   */
  private getStoryControlType(propType: string): string {
    if (propType === 'string') return 'text';
    if (propType === 'number') return 'number';
    if (propType === 'boolean') return 'boolean';
    if (propType.includes('=>')) return 'action';
    return 'object';
  }

  /**
   * Get default story value
   */
  private getDefaultStoryValue(prop: PropSpec): string {
    if (prop.defaultValue) return prop.defaultValue;
    if (prop.type === 'string') return `'${prop.name}'`;
    if (prop.type === 'number') return '0';
    if (prop.type === 'boolean') return 'true';
    return 'undefined';
  }

  /**
   * Generate test file
   */
  private async generateTestFile(component: ComponentSpec, componentDir: string): Promise<string> {
    const componentName = toPascalCase(component.name);
    const fileName = `${componentName}.test.tsx`;
    const filePath = path.join(componentDir, fileName);

    const requiredProps = component.props.filter((p) => p.required);

    const content = `import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ${componentName} } from './${componentName}';

describe('${componentName}', () => {
  it('renders without crashing', () => {
    render(
      <${componentName}
${requiredProps.map((prop) => `        ${prop.name}={${this.getTestPropValue(prop)}}`).join('\n')}
      />
    );
    expect(screen.getByRole('${this.determineRole(component)}')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    const customClass = 'custom-class';
    render(
      <${componentName}
${requiredProps.map((prop) => `        ${prop.name}={${this.getTestPropValue(prop)}}`).join('\n')}
        className={customClass}
      />
    );
    expect(screen.getByRole('${this.determineRole(component)}')).toHaveClass(customClass);
  });

${
  component.props.some((p) => p.name === 'onClick')
    ? `
  it('handles click events', () => {
    const handleClick = vi.fn();
    render(
      <${componentName}
${requiredProps.map((prop) => `        ${prop.name}={${this.getTestPropValue(prop)}}`).join('\n')}
        onClick={handleClick}
      />
    );
    screen.getByRole('${this.determineRole(component)}').click();
    expect(handleClick).toHaveBeenCalledOnce();
  });
`
    : ''
}
});
`;

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated test file: ${filePath}`);

    return filePath;
  }

  /**
   * Get test prop value
   */
  private getTestPropValue(prop: PropSpec): string {
    if (prop.defaultValue) return prop.defaultValue;
    if (prop.type === 'string') return `"test ${prop.name}"`;
    if (prop.type === 'number') return '42';
    if (prop.type === 'boolean') return 'true';
    if (prop.type.includes('=>')) return 'vi.fn()';
    return '{}';
  }

  /**
   * Generate tokens file
   */
  private async generateTokensFile(plan: ImplementationPlan): Promise<string> {
    const tokensDir = path.join(this.outputDir, 'tokens');
    await ensureDir(tokensDir);
    const filePath = path.join(tokensDir, 'design-tokens.ts');

    const content = `/**
 * Design Tokens
 * Extracted from Figma design
 * Generated at: ${plan.metadata.generatedAt}
 */

export const colors = ${JSON.stringify(plan.designTokens.colors, null, 2)};

export const spacing = ${JSON.stringify(plan.designTokens.spacing, null, 2)};

export const typography = ${JSON.stringify(plan.designTokens.typography, null, 2)};

export const shadows = ${JSON.stringify(plan.designTokens.shadows, null, 2)};

export const borderRadius = ${JSON.stringify(plan.designTokens.borderRadius, null, 2)};

export const breakpoints = ${JSON.stringify(plan.designTokens.breakpoints, null, 2)};

export const designTokens = {
  colors,
  spacing,
  typography,
  shadows,
  borderRadius,
  breakpoints,
};

export default designTokens;
`;

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated tokens file: ${filePath}`);

    return filePath;
  }

  /**
   * Generate index file
   */
  private async generateIndexFile(components: ComponentSpec[]): Promise<string> {
    const componentsDir = path.join(this.outputDir, 'components');
    const filePath = path.join(componentsDir, 'index.ts');

    let content = '/**\n * Component exports\n * Auto-generated\n */\n\n';

    const flatComponents = this.flattenComponents(components);

    for (const component of flatComponents) {
      const componentName = toPascalCase(component.name);
      content += `export { ${componentName} } from './${componentName}/${componentName}';\n`;
      content += `export type { ${componentName}Props } from './${componentName}/${componentName}';\n`;
    }

    await fs.writeFile(filePath, content, 'utf-8');
    log.info(`Generated index file: ${filePath}`);

    return filePath;
  }

  /**
   * Flatten component tree
   */
  private flattenComponents(components: ComponentSpec[]): ComponentSpec[] {
    const flat: ComponentSpec[] = [];

    for (const component of components) {
      flat.push(component);
      if (component.children) {
        flat.push(...this.flattenComponents(component.children));
      }
    }

    return flat;
  }
}

export default ComponentGenerator;
