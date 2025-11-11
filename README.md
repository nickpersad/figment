# Figma-to-Code Workflow

> Automated workflow system that uses Figma as the source of truth and leverages AI agents with MCPs (Model Context Protocols) to generate, validate, and review UI implementations with pixel-perfect accuracy.

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-blue)](https://www.typescriptlang.org/)
[![Node](https://img.shields.io/badge/Node-20+-green)](https://nodejs.org/)

## 🌟 Features

- **📋 Automated Implementation Planning**: Generates comprehensive implementation plans from Figma designs using AI
- **⚡ Code Generation**: Creates React/TypeScript components with proper typing, accessibility, and styling
- **🎨 Visual Regression Testing**: Compares implementation with Figma designs for pixel-perfect accuracy
- **♿ Accessibility Validation**: WCAG 2.1 AA/AAA compliance checking
- **📱 Responsive Testing**: Cross-viewport validation
- **🤖 AI-Powered Auto-Fix**: Automatically fixes common implementation issues
- **🔄 GitHub Integration**: Automated PR reviews and CI/CD workflows

## 🏗️ Architecture

```
figma-to-code-workflow/
├── src/
│   ├── mcps/                     # MCP integrations
│   │   ├── figma-client.ts       # Figma API client
│   │   ├── playwright-validator.ts # Visual testing
│   │   └── github-integration.ts  # GitHub API client
│   ├── generators/               # Code generation
│   │   ├── plan-generator.ts     # Implementation plans
│   │   ├── component-generator.ts # React components
│   │   └── token-extractor.ts    # Design tokens
│   ├── validators/               # Validation modules
│   │   ├── visual-diff.ts        # Visual comparison
│   │   ├── accessibility-checker.ts # A11y validation
│   │   └── responsive-tester.ts  # Responsive checks
│   └── workflows/                # Workflow orchestration
│       ├── generate-from-figma.ts
│       ├── validate-implementation.ts
│       └── auto-fix.ts
├── .github/workflows/            # CI/CD pipelines
├── generated/                    # Generated code output
└── docs/                         # Documentation

```

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- npm or pnpm
- Figma access token
- Anthropic API key (for AI features)
- GitHub token (for PR automation)

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd figma-to-code-workflow
```

2. Install dependencies:
```bash
npm install
```

3. Configure environment variables:
```bash
cp .env.example .env
```

Edit `.env` and add your API keys:
```env
FIGMA_ACCESS_TOKEN=your_figma_token
ANTHROPIC_API_KEY=your_anthropic_key
GITHUB_TOKEN=your_github_token
```

4. Build the project:
```bash
npm run build
```

## 📖 Usage

### Generate Implementation Plan

Create a comprehensive implementation plan from a Figma design:

```bash
npm run plan -- --figma-url="https://figma.com/file/..."
```

Output: `docs/implementation-plans/[component-name]-plan.json`

### Run Complete Workflow

Generate code from Figma design:

```bash
npm run workflow -- \
  --figma-url="https://figma.com/file/..." \
  --output="./generated"
```

This will:
1. Generate implementation plan
2. Extract design tokens
3. Generate React components
4. Create Storybook stories
5. Generate test files

### Validate Implementation

Validate your implementation against the Figma design:

```bash
npm run validate -- \
  --plan="docs/implementation-plans/component-plan.json" \
  --url="http://localhost:5173"
```

Runs:
- Visual diff comparison (95% accuracy threshold)
- Accessibility audit (WCAG 2.1 AA)
- Responsive testing (6 viewports)

### Auto-Fix Issues

Automatically fix validation issues using AI:

```bash
npm run auto-fix -- \
  --validation="generated/reports/validation-result.json" \
  --components="./generated"
```

## 🛠️ CLI Commands

### `npm run plan`
Generate implementation plan from Figma

**Options:**
- `--figma-url <url>` - Figma file or node URL (required)
- `--output <path>` - Output directory (default: `./docs/implementation-plans`)

### `npm run workflow`
Run complete Figma-to-code workflow

**Options:**
- `--figma-url <url>` - Figma file or node URL (required)
- `--output <path>` - Output directory (default: `./generated`)
- `--styling <framework>` - Styling framework: `tailwind` | `css-modules` (default: `tailwind`)
- `--skip-validation` - Skip validation after generation

### `npm run validate`
Validate implementation against Figma design

**Options:**
- `--plan <path>` - Path to implementation plan JSON (required)
- `--url <url>` - URL of implementation to validate (required)
- `--skip-visual` - Skip visual diff validation
- `--skip-accessibility` - Skip accessibility checks
- `--skip-responsive` - Skip responsive testing

### `npm run auto-fix`
Automatically fix validation issues

**Options:**
- `--validation <path>` - Path to validation result JSON (required)
- `--components <path>` - Path to components directory (required)
- `--max-iterations <number>` - Maximum fix iterations (default: 3)

## 🧪 Testing

### Run visual tests
```bash
npm run test:visual
```

### Run unit tests
```bash
npm test
```

### Run linter
```bash
npm run lint
```

## 📊 Reports

All validation reports are generated in `generated/reports/`:

- `validation-summary.md` - Overall validation summary
- `visual-diff-report.md` - Visual comparison results
- `accessibility-[component].md` - Accessibility audit per component
- `responsive-[component].md` - Responsive test results per component

## 🔄 CI/CD Integration

### GitHub Actions

The project includes two pre-configured workflows:

#### PR Review Workflow (`.github/workflows/pr-review.yml`)
Automatically runs on pull requests:
- Design parity check
- Accessibility audit
- TypeScript compilation
- ESLint validation
- Bundle size analysis
- Posts detailed review comment

#### Visual Regression Workflow (`.github/workflows/visual-regression.yml`)
Runs visual regression tests:
- Multi-browser testing (Chromium, Firefox, WebKit)
- Screenshot comparison
- Visual diff reporting
- Uploads artifacts

### Setup Secrets

Add these secrets to your GitHub repository:
- `FIGMA_ACCESS_TOKEN`
- `ANTHROPIC_API_KEY`
- `GITHUB_TOKEN` (automatically provided)

## 🎨 Generated Components

Components are generated with:

### ✅ TypeScript Support
- Full type definitions
- Props interfaces
- Type-safe event handlers

### ♿ Accessibility
- ARIA labels and roles
- Keyboard navigation
- Focus management
- Screen reader support

### 📱 Responsive Design
- Mobile-first approach
- Breakpoint-aware styling
- Flexible layouts

### 🎭 Storybook Stories
- Default state
- All interactive states
- Props documentation

### 🧪 Test Files
- Vitest unit tests
- Render tests
- Interaction tests

## 🔧 Configuration

### Design Tokens

Design tokens are extracted and saved in multiple formats:

- `generated/tokens/tokens.css` - CSS custom properties
- `generated/tokens/tailwind.config.ts` - Tailwind configuration
- `generated/tokens/design-tokens.ts` - TypeScript exports

### Validation Thresholds

Configure in `.env`:

```env
VISUAL_DIFF_THRESHOLD=0.95        # 95% accuracy required
ACCESSIBILITY_STRICT_MODE=true    # Use WCAG AAA instead of AA
```

## 📝 Implementation Plan Structure

Generated plans include:

```json
{
  "metadata": {
    "figmaUrl": "...",
    "nodeId": "...",
    "generatedAt": "..."
  },
  "overview": {
    "description": "...",
    "complexity": "simple|moderate|complex",
    "estimatedEffort": "..."
  },
  "componentBreakdown": [...],
  "designTokens": {...},
  "accessibility": {...},
  "responsive": {...},
  "animations": [...],
  "edgeCases": [...],
  "checklist": [...]
}
```

## 🤝 Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📄 License

MIT License - see [LICENSE](LICENSE) for details

## 🙏 Acknowledgments

- [Figma API](https://www.figma.com/developers/api)
- [Playwright](https://playwright.dev/)
- [Anthropic Claude](https://www.anthropic.com/)
- [Tailwind CSS](https://tailwindcss.com/)

## 📧 Support

For issues and questions:
- GitHub Issues: [Create an issue](<repository-url>/issues)
- Documentation: [View docs](./docs/)

---

**Built with ❤️ using Anthropic Claude and Model Context Protocol**
