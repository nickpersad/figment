import dotenv from 'dotenv';
import { z } from 'zod';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
dotenv.config({ path: path.join(__dirname, '../../.env') });

// Configuration schema
const ConfigSchema = z.object({
  figma: z.object({
    accessToken: z.string().min(1, 'FIGMA_ACCESS_TOKEN is required'),
    apiBaseUrl: z.string().default('https://api.figma.com/v1'),
  }),
  github: z.object({
    token: z.string().min(1, 'GITHUB_TOKEN is required'),
    apiBaseUrl: z.string().default('https://api.github.com'),
  }),
  anthropic: z.object({
    apiKey: z.string().min(1, 'ANTHROPIC_API_KEY is required'),
    model: z.string().default('claude-sonnet-4-5-20250929'),
  }),
  playwright: z.object({
    browsers: z.array(z.string()).default(['chromium', 'firefox', 'webkit']),
  }),
  mcp: z.object({
    figmaServerUrl: z.string().optional(),
    playwrightServerUrl: z.string().optional(),
    githubServerUrl: z.string().optional(),
  }),
  validation: z.object({
    visualDiffThreshold: z.number().min(0).max(1).default(0.95),
    accessibilityStrictMode: z.boolean().default(true),
  }),
  output: z.object({
    outputDir: z.string().default('./generated'),
    reportsDir: z.string().default('./generated/reports'),
  }),
});

export type Config = z.infer<typeof ConfigSchema>;

// Parse and validate configuration
function loadConfig(): Config {
  const rawConfig = {
    figma: {
      accessToken: process.env.FIGMA_ACCESS_TOKEN || '',
      apiBaseUrl: process.env.FIGMA_API_BASE_URL,
    },
    github: {
      token: process.env.GITHUB_TOKEN || '',
      apiBaseUrl: process.env.GITHUB_API_BASE_URL,
    },
    anthropic: {
      apiKey: process.env.ANTHROPIC_API_KEY || '',
      model: process.env.ANTHROPIC_MODEL,
    },
    playwright: {
      browsers: process.env.PLAYWRIGHT_BROWSERS
        ? process.env.PLAYWRIGHT_BROWSERS.split(',').map((b) => b.trim())
        : undefined,
    },
    mcp: {
      figmaServerUrl: process.env.MCP_FIGMA_SERVER_URL,
      playwrightServerUrl: process.env.MCP_PLAYWRIGHT_SERVER_URL,
      githubServerUrl: process.env.MCP_GITHUB_SERVER_URL,
    },
    validation: {
      visualDiffThreshold: process.env.VISUAL_DIFF_THRESHOLD
        ? parseFloat(process.env.VISUAL_DIFF_THRESHOLD)
        : undefined,
      accessibilityStrictMode: process.env.ACCESSIBILITY_STRICT_MODE === 'true',
    },
    output: {
      outputDir: process.env.OUTPUT_DIR,
      reportsDir: process.env.REPORTS_DIR,
    },
  };

  try {
    return ConfigSchema.parse(rawConfig);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const missingFields = error.errors.map((err) => err.path.join('.')).join(', ');
      throw new Error(
        `Configuration validation failed. Missing or invalid fields: ${missingFields}\n` +
          'Please check your .env file and ensure all required variables are set.\n' +
          'See .env.example for reference.'
      );
    }
    throw error;
  }
}

export const config = loadConfig();

export default config;
