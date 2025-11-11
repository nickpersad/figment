import axios, { AxiosInstance } from 'axios';
import { config } from '../utils/config.js';
import log from '../utils/logger.js';
import { FigmaNode, DesignTokens, RGBA } from '../types/index.js';
import { retry } from '../utils/helpers.js';

/**
 * Figma MCP Client
 * Handles all interactions with the Figma API
 */
export class FigmaClient {
  private client: AxiosInstance;
  private accessToken: string;

  constructor(accessToken?: string) {
    this.accessToken = accessToken || config.figma.accessToken;
    this.client = axios.create({
      baseURL: config.figma.apiBaseUrl,
      headers: {
        'X-Figma-Token': this.accessToken,
      },
      timeout: 30000,
    });

    log.info('Figma client initialized');
  }

  /**
   * Get file metadata and structure
   */
  async getFile(fileKey: string): Promise<{ document: FigmaNode; name: string }> {
    log.info('Fetching Figma file', { fileKey });

    try {
      const response = await retry(() => this.client.get(`/files/${fileKey}`), {
        maxAttempts: 3,
      });

      log.info('Successfully fetched Figma file', { fileKey, name: response.data.name });
      return {
        document: response.data.document as FigmaNode,
        name: response.data.name,
      };
    } catch (error) {
      log.error('Failed to fetch Figma file', error, { fileKey });
      throw new Error(`Failed to fetch Figma file: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get a specific node by ID
   */
  async getNode(fileKey: string, nodeId: string): Promise<FigmaNode> {
    log.info('Fetching Figma node', { fileKey, nodeId });

    try {
      const response = await retry(
        () =>
          this.client.get(`/files/${fileKey}/nodes`, {
            params: { ids: nodeId },
          }),
        { maxAttempts: 3 }
      );

      const nodeData = response.data.nodes[nodeId];
      if (!nodeData) {
        throw new Error(`Node ${nodeId} not found in file ${fileKey}`);
      }

      log.info('Successfully fetched Figma node', { fileKey, nodeId });
      return nodeData.document as FigmaNode;
    } catch (error) {
      log.error('Failed to fetch Figma node', error, { fileKey, nodeId });
      throw new Error(`Failed to fetch Figma node: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Get images/exports from Figma
   */
  async getImages(
    fileKey: string,
    nodeIds: string[],
    options: {
      format?: 'png' | 'jpg' | 'svg' | 'pdf';
      scale?: number;
    } = {}
  ): Promise<Record<string, string>> {
    const { format = 'png', scale = 2 } = options;

    log.info('Fetching Figma images', { fileKey, nodeIds, format, scale });

    try {
      const response = await retry(
        () =>
          this.client.get(`/images/${fileKey}`, {
            params: {
              ids: nodeIds.join(','),
              format,
              scale,
            },
          }),
        { maxAttempts: 3 }
      );

      const images = response.data.images as Record<string, string>;
      log.info('Successfully fetched Figma images', {
        fileKey,
        count: Object.keys(images).length,
      });

      return images;
    } catch (error) {
      log.error('Failed to fetch Figma images', error, { fileKey, nodeIds });
      throw new Error(`Failed to fetch Figma images: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Extract design tokens from file
   */
  async extractDesignTokens(fileKey: string): Promise<DesignTokens> {
    log.info('Extracting design tokens', { fileKey });

    try {
      const { document } = await this.getFile(fileKey);

      const tokens: DesignTokens = {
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

      // Traverse document to extract tokens
      this.traverseNode(document, tokens);

      log.info('Successfully extracted design tokens', {
        fileKey,
        colorCount: Object.keys(tokens.colors).length,
        typographyCount: Object.keys(tokens.typography).length,
      });

      return tokens;
    } catch (error) {
      log.error('Failed to extract design tokens', error, { fileKey });
      throw new Error(`Failed to extract design tokens: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Traverse node tree and extract tokens
   */
  private traverseNode(node: FigmaNode, tokens: DesignTokens): void {
    // Extract colors from fills
    if (node.fills && Array.isArray(node.fills)) {
      node.fills.forEach((fill, index) => {
        if (fill.type === 'SOLID' && fill.color) {
          const colorKey = `${node.name}-fill-${index}`;
          tokens.colors[colorKey] = this.rgbaToHex(fill.color);
        }
      });
    }

    // Extract colors from strokes
    if (node.strokes && Array.isArray(node.strokes)) {
      node.strokes.forEach((stroke, index) => {
        if (stroke.type === 'SOLID' && stroke.color) {
          const colorKey = `${node.name}-stroke-${index}`;
          tokens.colors[colorKey] = this.rgbaToHex(stroke.color);
        }
      });
    }

    // Extract typography
    if (node.style && node.type === 'TEXT') {
      const typographyKey = node.name;
      tokens.typography[typographyKey] = {
        fontFamily: node.style.fontFamily,
        fontSize: `${node.style.fontSize}px`,
        fontWeight: node.style.fontWeight,
        lineHeight: node.style.lineHeightPx ? `${node.style.lineHeightPx}px` : 'normal',
        letterSpacing: node.style.letterSpacing ? `${node.style.letterSpacing}px` : undefined,
      };
    }

    // Extract spacing from padding
    if (node.paddingLeft !== undefined) {
      tokens.spacing[`${node.name}-padding-left`] = `${node.paddingLeft}px`;
    }
    if (node.paddingRight !== undefined) {
      tokens.spacing[`${node.name}-padding-right`] = `${node.paddingRight}px`;
    }
    if (node.paddingTop !== undefined) {
      tokens.spacing[`${node.name}-padding-top`] = `${node.paddingTop}px`;
    }
    if (node.paddingBottom !== undefined) {
      tokens.spacing[`${node.name}-padding-bottom`] = `${node.paddingBottom}px`;
    }
    if (node.itemSpacing !== undefined) {
      tokens.spacing[`${node.name}-item-spacing`] = `${node.itemSpacing}px`;
    }

    // Extract border radius
    if (node.cornerRadius !== undefined) {
      tokens.borderRadius[node.name] = `${node.cornerRadius}px`;
    }

    // Extract shadows
    if (node.effects && Array.isArray(node.effects)) {
      node.effects.forEach((effect, index) => {
        if (effect.type === 'DROP_SHADOW' && effect.visible) {
          const shadowKey = `${node.name}-shadow-${index}`;
          tokens.shadows[shadowKey] = this.effectToCssShadow(effect);
        }
      });
    }

    // Recursively process children
    if (node.children) {
      node.children.forEach((child) => this.traverseNode(child, tokens));
    }
  }

  /**
   * Convert RGBA to hex
   */
  private rgbaToHex(rgba: RGBA): string {
    const r = Math.round(rgba.r * 255);
    const g = Math.round(rgba.g * 255);
    const b = Math.round(rgba.b * 255);
    return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  }

  /**
   * Convert effect to CSS shadow
   */
  private effectToCssShadow(effect: any): string {
    const x = effect.offset?.x || 0;
    const y = effect.offset?.y || 0;
    const blur = effect.radius || 0;
    const spread = effect.spread || 0;
    const color = effect.color ? this.rgbaToHex(effect.color) : '#000000';
    return `${x}px ${y}px ${blur}px ${spread}px ${color}`;
  }

  /**
   * Get component hierarchy
   */
  async getComponentHierarchy(fileKey: string, nodeId?: string): Promise<FigmaNode> {
    log.info('Getting component hierarchy', { fileKey, nodeId });

    if (nodeId) {
      return await this.getNode(fileKey, nodeId);
    }

    const { document } = await this.getFile(fileKey);
    return document;
  }

  /**
   * Get component metadata
   */
  getComponentMetadata(node: FigmaNode): {
    isComponent: boolean;
    hasVariants: boolean;
    layoutMode: string;
    constraints: any;
  } {
    return {
      isComponent: node.type === 'COMPONENT' || node.type === 'COMPONENT_SET',
      hasVariants: node.type === 'COMPONENT_SET',
      layoutMode: node.layoutMode || 'NONE',
      constraints: node.constraints,
    };
  }
}

export default FigmaClient;
