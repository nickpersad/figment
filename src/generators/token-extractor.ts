import { FigmaClient } from '../mcps/figma-client.js';
import { FigmaNode, DesignTokens, TypographyToken } from '../types/index.js';
import { rgbaToHex, pxToRem, toCamelCase, slugify } from '../utils/helpers.js';
import log from '../utils/logger.js';

/**
 * Design Token Extractor
 * Extracts design tokens from Figma designs
 */
export class TokenExtractor {
  private figmaClient: FigmaClient;
  private tokens: DesignTokens;

  constructor(figmaClient: FigmaClient) {
    this.figmaClient = figmaClient;
    this.tokens = {
      colors: {},
      spacing: {},
      typography: {},
      shadows: {},
      borderRadius: {},
      breakpoints: {
        mobile: '640px',
        tablet: '768px',
        desktop: '1024px',
        wide: '1280px',
      },
    };
  }

  /**
   * Extract all design tokens from a Figma file
   */
  async extractTokens(fileKey: string, nodeId?: string): Promise<DesignTokens> {
    log.info('Extracting design tokens', { fileKey, nodeId });

    try {
      let rootNode: FigmaNode;

      if (nodeId) {
        rootNode = await this.figmaClient.getNode(fileKey, nodeId);
      } else {
        const file = await this.figmaClient.getFile(fileKey);
        rootNode = file.document;
      }

      // Reset tokens
      this.tokens = {
        colors: {},
        spacing: {},
        typography: {},
        shadows: {},
        borderRadius: {},
        breakpoints: {
          mobile: '640px',
          tablet: '768px',
          desktop: '1024px',
          wide: '1280px',
        },
      };

      // Traverse and extract tokens
      this.traverseNode(rootNode);

      // Deduplicate and organize tokens
      this.deduplicateTokens();

      log.info('Design tokens extracted successfully', {
        colors: Object.keys(this.tokens.colors).length,
        spacing: Object.keys(this.tokens.spacing).length,
        typography: Object.keys(this.tokens.typography).length,
        shadows: Object.keys(this.tokens.shadows).length,
        borderRadius: Object.keys(this.tokens.borderRadius).length,
      });

      return this.tokens;
    } catch (error) {
      log.error('Failed to extract design tokens', error, { fileKey, nodeId });
      throw error;
    }
  }

  /**
   * Traverse node tree and extract tokens
   */
  private traverseNode(node: FigmaNode, depth: number = 0): void {
    // Extract colors
    this.extractColors(node);

    // Extract typography
    this.extractTypography(node);

    // Extract spacing
    this.extractSpacing(node);

    // Extract shadows
    this.extractShadows(node);

    // Extract border radius
    this.extractBorderRadius(node);

    // Recursively process children
    if (node.children && depth < 10) {
      // Limit depth to prevent infinite loops
      for (const child of node.children) {
        this.traverseNode(child, depth + 1);
      }
    }
  }

  /**
   * Extract color tokens
   */
  private extractColors(node: FigmaNode): void {
    const nodeName = slugify(node.name);

    // Extract from fills
    if (node.fills && Array.isArray(node.fills)) {
      node.fills.forEach((fill, index) => {
        if (fill.type === 'SOLID' && fill.color && fill.visible !== false) {
          const colorKey = `${nodeName}-fill${node.fills!.length > 1 ? `-${index}` : ''}`;
          this.tokens.colors[colorKey] = rgbaToHex(fill.color);
        }
      });
    }

    // Extract from strokes
    if (node.strokes && Array.isArray(node.strokes)) {
      node.strokes.forEach((stroke, index) => {
        if (stroke.type === 'SOLID' && stroke.color && stroke.visible !== false) {
          const colorKey = `${nodeName}-stroke${node.strokes!.length > 1 ? `-${index}` : ''}`;
          this.tokens.colors[colorKey] = rgbaToHex(stroke.color);
        }
      });
    }

    // Extract from effects (for shadow colors)
    if (node.effects && Array.isArray(node.effects)) {
      node.effects.forEach((effect, index) => {
        if (effect.color && effect.visible !== false) {
          const colorKey = `${nodeName}-effect-${index}`;
          this.tokens.colors[colorKey] = rgbaToHex(effect.color);
        }
      });
    }
  }

  /**
   * Extract typography tokens
   */
  private extractTypography(node: FigmaNode): void {
    if (node.type === 'TEXT' && node.style) {
      const typographyKey = toCamelCase(node.name);

      this.tokens.typography[typographyKey] = {
        fontFamily: node.style.fontFamily,
        fontSize: pxToRem(node.style.fontSize),
        fontWeight: node.style.fontWeight,
        lineHeight: node.style.lineHeightPx ? pxToRem(node.style.lineHeightPx) : 'normal',
        letterSpacing: node.style.letterSpacing ? `${node.style.letterSpacing}px` : undefined,
      };
    }
  }

  /**
   * Extract spacing tokens
   */
  private extractSpacing(node: FigmaNode): void {
    const nodeName = slugify(node.name);

    // Extract padding
    if (node.paddingLeft !== undefined && node.paddingLeft > 0) {
      this.tokens.spacing[`${nodeName}-padding-left`] = pxToRem(node.paddingLeft);
    }
    if (node.paddingRight !== undefined && node.paddingRight > 0) {
      this.tokens.spacing[`${nodeName}-padding-right`] = pxToRem(node.paddingRight);
    }
    if (node.paddingTop !== undefined && node.paddingTop > 0) {
      this.tokens.spacing[`${nodeName}-padding-top`] = pxToRem(node.paddingTop);
    }
    if (node.paddingBottom !== undefined && node.paddingBottom > 0) {
      this.tokens.spacing[`${nodeName}-padding-bottom`] = pxToRem(node.paddingBottom);
    }

    // Extract item spacing (gap)
    if (node.itemSpacing !== undefined && node.itemSpacing > 0) {
      this.tokens.spacing[`${nodeName}-gap`] = pxToRem(node.itemSpacing);
    }

    // Extract dimensions for common spacing values
    if (node.absoluteBoundingBox) {
      const width = node.absoluteBoundingBox.width;
      const height = node.absoluteBoundingBox.height;

      // Only extract if dimensions are common spacing values (8, 16, 24, 32, etc.)
      if (this.isCommonSpacingValue(width)) {
        this.tokens.spacing[`spacing-${width}`] = pxToRem(width);
      }
      if (this.isCommonSpacingValue(height)) {
        this.tokens.spacing[`spacing-${height}`] = pxToRem(height);
      }
    }
  }

  /**
   * Check if a value is a common spacing value
   */
  private isCommonSpacingValue(value: number): boolean {
    const commonValues = [4, 8, 12, 16, 20, 24, 32, 40, 48, 56, 64];
    return commonValues.includes(value);
  }

  /**
   * Extract shadow tokens
   */
  private extractShadows(node: FigmaNode): void {
    if (node.effects && Array.isArray(node.effects)) {
      const nodeName = slugify(node.name);

      node.effects.forEach((effect, index) => {
        if (effect.type === 'DROP_SHADOW' && effect.visible !== false) {
          const shadowKey = `${nodeName}-shadow${node.effects!.length > 1 ? `-${index}` : ''}`;
          const x = effect.offset?.x || 0;
          const y = effect.offset?.y || 0;
          const blur = effect.radius || 0;
          const spread = effect.spread || 0;
          const color = effect.color ? rgbaToHex(effect.color) : '#000000';

          this.tokens.shadows[shadowKey] = `${x}px ${y}px ${blur}px ${spread}px ${color}`;
        }
      });
    }
  }

  /**
   * Extract border radius tokens
   */
  private extractBorderRadius(node: FigmaNode): void {
    if (node.cornerRadius !== undefined && node.cornerRadius > 0) {
      const nodeName = slugify(node.name);
      this.tokens.borderRadius[nodeName] = pxToRem(node.cornerRadius);
    }
  }

  /**
   * Deduplicate tokens and create semantic names
   */
  private deduplicateTokens(): void {
    // Deduplicate colors
    const colorMap = new Map<string, string[]>();
    for (const [key, value] of Object.entries(this.tokens.colors)) {
      if (!colorMap.has(value)) {
        colorMap.set(value, []);
      }
      colorMap.get(value)!.push(key);
    }

    // Create semantic color names
    const semanticColors: Record<string, string> = {};
    for (const [color, keys] of colorMap.entries()) {
      if (keys.length === 1) {
        semanticColors[keys[0]] = color;
      } else {
        // Use the shortest key as the primary name
        const primaryKey = keys.reduce((a, b) => (a.length < b.length ? a : b));
        semanticColors[primaryKey] = color;

        // Create aliases for other keys
        keys.forEach((key) => {
          if (key !== primaryKey) {
            semanticColors[key] = `var(--color-${primaryKey})`;
          }
        });
      }
    }
    this.tokens.colors = semanticColors;

    // Similar deduplication for spacing
    const spacingMap = new Map<string, string[]>();
    for (const [key, value] of Object.entries(this.tokens.spacing)) {
      if (!spacingMap.has(value)) {
        spacingMap.set(value, []);
      }
      spacingMap.get(value)!.push(key);
    }

    const semanticSpacing: Record<string, string> = {};
    for (const [spacing, keys] of spacingMap.entries()) {
      const primaryKey = keys[0];
      semanticSpacing[primaryKey] = spacing;
    }
    this.tokens.spacing = semanticSpacing;
  }

  /**
   * Generate CSS custom properties from tokens
   */
  generateCSSVariables(): string {
    let css = ':root {\n';

    // Colors
    css += '  /* Colors */\n';
    for (const [key, value] of Object.entries(this.tokens.colors)) {
      css += `  --color-${key}: ${value};\n`;
    }

    // Spacing
    css += '\n  /* Spacing */\n';
    for (const [key, value] of Object.entries(this.tokens.spacing)) {
      css += `  --spacing-${key}: ${value};\n`;
    }

    // Typography
    css += '\n  /* Typography */\n';
    for (const [key, token] of Object.entries(this.tokens.typography)) {
      css += `  --font-${key}-family: ${token.fontFamily};\n`;
      css += `  --font-${key}-size: ${token.fontSize};\n`;
      css += `  --font-${key}-weight: ${token.fontWeight};\n`;
      css += `  --font-${key}-line-height: ${token.lineHeight};\n`;
      if (token.letterSpacing) {
        css += `  --font-${key}-letter-spacing: ${token.letterSpacing};\n`;
      }
    }

    // Shadows
    css += '\n  /* Shadows */\n';
    for (const [key, value] of Object.entries(this.tokens.shadows)) {
      css += `  --shadow-${key}: ${value};\n`;
    }

    // Border Radius
    css += '\n  /* Border Radius */\n';
    for (const [key, value] of Object.entries(this.tokens.borderRadius)) {
      css += `  --radius-${key}: ${value};\n`;
    }

    // Breakpoints
    css += '\n  /* Breakpoints */\n';
    for (const [key, value] of Object.entries(this.tokens.breakpoints)) {
      css += `  --breakpoint-${key}: ${value};\n`;
    }

    css += '}\n';

    return css;
  }

  /**
   * Generate Tailwind config from tokens
   */
  generateTailwindConfig(): string {
    const config = {
      theme: {
        extend: {
          colors: this.tokens.colors,
          spacing: this.tokens.spacing,
          fontFamily: this.extractFontFamilies(),
          fontSize: this.extractFontSizes(),
          fontWeight: this.extractFontWeights(),
          boxShadow: this.tokens.shadows,
          borderRadius: this.tokens.borderRadius,
          screens: this.tokens.breakpoints,
        },
      },
    };

    return `export default ${JSON.stringify(config, null, 2)};`;
  }

  /**
   * Extract unique font families
   */
  private extractFontFamilies(): Record<string, string> {
    const families: Record<string, string> = {};
    for (const [key, token] of Object.entries(this.tokens.typography)) {
      const familyKey = toCamelCase(key);
      families[familyKey] = token.fontFamily;
    }
    return families;
  }

  /**
   * Extract unique font sizes
   */
  private extractFontSizes(): Record<string, string> {
    const sizes: Record<string, string> = {};
    for (const [key, token] of Object.entries(this.tokens.typography)) {
      const sizeKey = toCamelCase(key);
      sizes[sizeKey] = token.fontSize;
    }
    return sizes;
  }

  /**
   * Extract unique font weights
   */
  private extractFontWeights(): Record<string, number> {
    const weights: Record<string, number> = {};
    for (const [key, token] of Object.entries(this.tokens.typography)) {
      const weightKey = toCamelCase(key);
      weights[weightKey] = token.fontWeight;
    }
    return weights;
  }
}

export default TokenExtractor;
