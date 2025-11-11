# Architecture Overview

This document provides a detailed overview of the Figma-to-Code Workflow system architecture.

## System Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         CLI Interface                            │
│                     (src/cli.ts)                                │
└────────────────────────────┬────────────────────────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         │                   │                   │
         ▼                   ▼                   ▼
┌────────────────┐  ┌─────────────────┐  ┌──────────────────┐
│   Workflows    │  │   Generators    │  │   Validators     │
├────────────────┤  ├─────────────────┤  ├──────────────────┤
│ • generate     │  │ • plan          │  │ • visual-diff    │
│ • validate     │  │ • component     │  │ • accessibility  │
│ • auto-fix     │  │ • token         │  │ • responsive     │
└────────┬───────┘  └────────┬────────┘  └────────┬─────────┘
         │                   │                     │
         └───────────────────┼─────────────────────┘
                             │
         ┌───────────────────┼───────────────────┐
         │                   │                   │
         ▼                   ▼                   ▼
┌────────────────┐  ┌─────────────────┐  ┌──────────────────┐
│  Figma MCP     │  │ Playwright MCP  │  │  GitHub MCP      │
├────────────────┤  ├─────────────────┤  ├──────────────────┤
│ • API client   │  │ • Browser auto  │  │ • PR management  │
│ • Node fetch   │  │ • Screenshots   │  │ • Reviews        │
│ • Tokens       │  │ • Visual diff   │  │ • Status checks  │
└────────────────┘  └─────────────────┘  └──────────────────┘
```

## Core Components

### 1. MCP Layer (Model Context Protocol)

The MCP layer provides abstracted interfaces to external services:

#### Figma MCP (`src/mcps/figma-client.ts`)

**Responsibilities:**
- Connect to Figma REST API
- Fetch design files and nodes
- Extract component metadata
- Download design assets
- Parse design structure

**Key Methods:**
```typescript
getFile(fileKey: string): Promise<FigmaNode>
getNode(fileKey: string, nodeId: string): Promise<FigmaNode>
getImages(fileKey: string, nodeIds: string[]): Promise<Record<string, string>>
extractDesignTokens(fileKey: string): Promise<DesignTokens>
```

#### Playwright MCP (`src/mcps/playwright-validator.ts`)

**Responsibilities:**
- Launch and manage browsers
- Capture screenshots
- Compare images pixel-by-pixel
- Test across viewports
- Generate visual diff reports

**Key Methods:**
```typescript
captureComponentScreenshot(url: string, selector: string): Promise<string>
compareScreenshots(img1: string, img2: string): Promise<ComparisonResult>
validateImplementation(...): Promise<VisualDiffResult>
testResponsive(...): Promise<ResponsiveReport>
```

#### GitHub MCP (`src/mcps/github-integration.ts`)

**Responsibilities:**
- Create and manage PRs
- Post review comments
- Update check statuses
- Fetch PR files
- Manage repository metadata

**Key Methods:**
```typescript
createPullRequest(...): Promise<{ number: number; url: string }>
addReviewComments(...): Promise<void>
postReviewSummary(...): Promise<void>
updateCheckStatus(...): Promise<void>
```

### 2. Generator Layer

#### Plan Generator (`src/generators/plan-generator.ts`)

**Purpose:** Creates comprehensive implementation plans from Figma designs

**Process:**
1. Fetch Figma node structure
2. Analyze component hierarchy
3. Extract props and states
4. Use AI (Claude) to enhance plan with:
   - Accessibility requirements
   - State management needs
   - Responsive behaviors
   - Edge cases
   - Animation specs
5. Generate structured JSON plan

**AI Integration:**
Uses Anthropic Claude to analyze designs and provide:
- Component descriptions
- State management recommendations
- Accessibility best practices
- Edge case handling
- Implementation checklists

#### Component Generator (`src/generators/component-generator.ts`)

**Purpose:** Generates React/TypeScript components from implementation plans

**Output per Component:**
- `Component.tsx` - Main component file with:
  - TypeScript interfaces
  - React component implementation
  - Accessibility attributes
  - Responsive classes
- `Component.module.css` - CSS modules (if selected)
- `Component.stories.tsx` - Storybook stories
- `Component.test.tsx` - Vitest unit tests

**Features:**
- Type-safe prop interfaces
- Accessibility-first approach
- Responsive design utilities
- Interactive state management
- ARIA attributes

#### Token Extractor (`src/generators/token-extractor.ts`)

**Purpose:** Extracts and organizes design tokens from Figma

**Extracted Tokens:**
- **Colors:** Fill and stroke colors
- **Typography:** Font families, sizes, weights, line heights
- **Spacing:** Padding, margins, gaps
- **Shadows:** Drop shadows, inner shadows
- **Border Radius:** Corner radius values
- **Breakpoints:** Responsive breakpoints

**Output Formats:**
- CSS custom properties
- Tailwind configuration
- TypeScript constants

### 3. Validator Layer

#### Visual Diff Validator (`src/validators/visual-diff.ts`)

**Purpose:** Compares implementation with Figma designs

**Process:**
1. Fetch Figma design images (2x scale)
2. Capture implementation screenshots
3. Resize to match dimensions
4. Pixel-by-pixel comparison using pixelmatch
5. Calculate accuracy percentage
6. Generate diff images highlighting discrepancies
7. Categorize issues by severity

**Accuracy Calculation:**
```typescript
accuracy = 1 - (diffPixels / totalPixels)
```

**Threshold:** Configurable (default: 95%)

#### Accessibility Checker (`src/validators/accessibility-checker.ts`)

**Purpose:** Validates WCAG 2.1 compliance

**Checks:**
- Color contrast ratios
- ARIA attributes
- Keyboard accessibility
- Focus indicators
- Semantic HTML
- Image alt text
- Form labels
- Heading hierarchy

**WCAG Levels:**
- Level A (basic)
- Level AA (standard) - default
- Level AAA (enhanced)

**Severity Levels:**
- Critical: Blocks users completely
- Serious: Major barriers
- Moderate: Some users affected
- Minor: Best practice issues

#### Responsive Tester (`src/validators/responsive-tester.ts`)

**Purpose:** Tests component behavior across viewports

**Default Viewports:**
- Mobile: 375x667 (iPhone SE)
- Mobile Landscape: 667x375
- Tablet: 768x1024 (iPad)
- Tablet Landscape: 1024x768
- Desktop: 1280x720
- Desktop Large: 1920x1080

**Tests:**
- Layout integrity
- Content visibility
- Overflow issues
- Touch target sizes
- Spacing consistency

### 4. Workflow Layer

#### Generate-from-Figma Workflow (`src/workflows/generate-from-figma.ts`)

**Main orchestration workflow**

**Steps:**
1. Generate implementation plan
2. Extract design tokens
3. Generate components
4. Save all artifacts
5. Generate reports

**Outputs:**
- Implementation plan (JSON + Markdown)
- Design tokens (CSS + Tailwind + TS)
- React components
- Storybook stories
- Test files

#### Validate-Implementation Workflow (`src/workflows/validate-implementation.ts`)

**Validation orchestration workflow**

**Steps:**
1. Load implementation plan
2. Run visual diff validation
3. Run accessibility checks
4. Run responsive tests
5. Aggregate results
6. Generate summary report

**Outputs:**
- Validation result JSON
- Summary report (Markdown)
- Individual component reports
- Visual diff screenshots

#### Auto-Fix Workflow (`src/workflows/auto-fix.ts`)

**AI-powered fix application workflow**

**Steps:**
1. Prioritize issues by severity
2. For each critical issue:
   - Read affected component
   - Generate fix using Claude
   - Parse fix instructions
   - Apply code changes
3. Re-validate (iteration loop)

**AI Prompting:**
```typescript
{
  issue: { type, severity, description, context },
  currentCode: string
} -> {
  oldCode: string,
  newCode: string,
  reason: string
}
```

## Data Flow

### Generation Flow

```
Figma URL
    ↓
[Parse URL] → fileKey, nodeId
    ↓
[Figma MCP] → Fetch design
    ↓
[Token Extractor] → Extract tokens
    ↓
[Plan Generator] → Analyze + AI enhancement
    ↓
[Component Generator] → Generate code
    ↓
File System → Save artifacts
```

### Validation Flow

```
Implementation URL + Plan
    ↓
[Figma MCP] → Fetch reference images
    ↓
[Playwright MCP] → Capture screenshots
    ↓
[Visual Diff] → Compare images
    ↓
[Accessibility] → Run a11y checks
    ↓
[Responsive] → Test viewports
    ↓
[Aggregate] → Combine results
    ↓
Reports → Generate markdown/JSON
```

### Auto-Fix Flow

```
Validation Result
    ↓
[Prioritize] → Sort by severity
    ↓
[For each issue]
    ↓
[Read Code] → Load affected file
    ↓
[Claude API] → Generate fix
    ↓
[Parse Fix] → Extract old/new code
    ↓
[Apply] → Replace code
    ↓
[Iterate] → Until max iterations or all fixed
```

## Technology Stack

### Core Technologies
- **TypeScript 5.7** - Type-safe development
- **Node.js 20+** - Runtime environment
- **ESM** - Modern module system

### Key Dependencies
- **@anthropic-ai/sdk** - Claude AI integration
- **@playwright/test** - Browser automation
- **@octokit/rest** - GitHub API client
- **figma-js** - Figma API wrapper
- **pixelmatch** - Image comparison
- **commander** - CLI framework
- **chalk** - Terminal styling
- **winston** - Logging
- **zod** - Schema validation

### Development Tools
- **tsx** - TypeScript execution
- **vitest** - Unit testing
- **eslint** - Linting
- **prettier** - Code formatting

## Error Handling Strategy

### Retry Logic
All network operations use exponential backoff:
```typescript
retry(fn, {
  maxAttempts: 3,
  initialDelay: 1000,
  factor: 2,
  maxDelay: 10000
})
```

### Logging
Structured logging with context:
```typescript
log.error('Operation failed', error, { context })
log.workflow('step', 'status', { metrics })
```

### Graceful Degradation
- AI enhancement failure → fallback to basic plan
- Visual validation failure → continue with other checks
- Individual component failure → continue with remaining components

## Performance Considerations

### Concurrency
- Parallel browser launches for multi-viewport testing
- Concurrent image downloads
- Batch API requests where possible

### Caching
- Browser instances reused across tests
- Figma images cached during session
- Design tokens cached between generations

### Optimization
- Progressive screenshot capture
- Lazy component loading
- Incremental validation

## Security

### API Keys
- Stored in environment variables
- Never logged or exposed
- Validated on startup

### File System
- All writes to designated directories
- Path traversal prevention
- Safe file operations

### Network
- HTTPS only
- Request timeouts
- Rate limiting respect

## Extensibility

### Adding New Validators
1. Implement validator interface
2. Add to validation workflow
3. Update report generation

### Custom Component Templates
1. Extend ComponentGenerator
2. Override generation methods
3. Configure via options

### Additional MCPs
1. Implement MCP interface
2. Add authentication
3. Integrate with workflows

## Testing Strategy

### Unit Tests
- Individual module testing
- Mock external dependencies
- Type checking

### Integration Tests
- Workflow testing
- MCP integration
- End-to-end scenarios

### Visual Tests
- Playwright E2E tests
- Screenshot comparison
- Cross-browser validation

## Deployment

### Local Development
```bash
npm install
npm run build
npm run dev
```

### CI/CD
- GitHub Actions workflows
- Automated PR reviews
- Visual regression testing

### Production
- Build for distribution
- Environment configuration
- Monitoring and logging

---

For implementation details, see the source code in `src/`.
