# Getting Started with Figma-to-Code Workflow

This guide will help you set up and run your first Figma-to-code workflow.

## Prerequisites

Before you begin, ensure you have:

1. **Node.js 20+** installed
2. **A Figma account** with access to designs
3. **API Keys**:
   - Figma Personal Access Token
   - Anthropic API Key (for AI features)
   - GitHub Personal Access Token (for PR automation)

## Step 1: Get Your API Keys

### Figma Access Token

1. Go to [Figma Settings](https://www.figma.com/settings)
2. Scroll to "Personal access tokens"
3. Click "Create new token"
4. Give it a name (e.g., "Figma-to-Code Workflow")
5. Copy the token (you won't be able to see it again!)

### Anthropic API Key

1. Go to [Anthropic Console](https://console.anthropic.com/)
2. Navigate to API Keys
3. Create a new key
4. Copy the key

### GitHub Token (Optional, for PR automation)

1. Go to [GitHub Settings > Developer settings > Personal access tokens](https://github.com/settings/tokens)
2. Click "Generate new token (classic)"
3. Select scopes: `repo`, `workflow`
4. Generate and copy the token

## Step 2: Installation

```bash
# Clone the repository
git clone <your-repo-url>
cd figma-to-code-workflow

# Install dependencies
npm install

# Copy environment template
cp .env.example .env
```

## Step 3: Configure Environment

Edit `.env` and add your keys:

```env
FIGMA_ACCESS_TOKEN=figd_your_token_here
ANTHROPIC_API_KEY=sk-ant-your_key_here
GITHUB_TOKEN=ghp_your_token_here
```

## Step 4: Build the Project

```bash
npm run build
```

## Step 5: Your First Workflow

### Example: Generate Components from Figma

1. **Get your Figma URL**:
   - Open your Figma file
   - Select the frame/component you want to generate
   - Copy the URL from your browser

2. **Run the workflow**:
```bash
npm run workflow -- --figma-url="YOUR_FIGMA_URL"
```

This will:
- Analyze the Figma design
- Generate an implementation plan
- Extract design tokens
- Generate React components
- Create Storybook stories
- Generate test files

### Output Structure

After running, you'll find:

```
generated/
├── components/
│   └── YourComponent/
│       ├── YourComponent.tsx      # Component code
│       ├── YourComponent.stories.tsx  # Storybook
│       └── YourComponent.test.tsx  # Tests
├── tokens/
│   ├── tokens.css                 # CSS variables
│   ├── tailwind.config.ts         # Tailwind config
│   └── design-tokens.ts           # TS exports
└── reports/                       # Validation reports

docs/implementation-plans/
└── YourComponent-plan.json        # Implementation plan
```

## Step 6: Review Generated Code

1. **Check the implementation plan**:
```bash
cat docs/implementation-plans/*-plan.json
```

2. **Review generated components**:
```bash
ls -la generated/components/
```

3. **View design tokens**:
```bash
cat generated/tokens/tokens.css
```

## Step 7: Set Up Development Environment

To test your components:

1. **Create a minimal React app** (if you don't have one):
```bash
npm create vite@latest my-app -- --template react-ts
cd my-app
npm install
```

2. **Copy generated components**:
```bash
cp -r ../figma-to-code-workflow/generated/components ./src/
cp -r ../figma-to-code-workflow/generated/tokens ./src/
```

3. **Start dev server**:
```bash
npm run dev
```

## Step 8: Validate Your Implementation

Once your dev server is running:

```bash
npm run validate -- \
  --plan="docs/implementation-plans/YourComponent-plan.json" \
  --url="http://localhost:5173"
```

This will run:
- ✅ Visual diff comparison
- ♿ Accessibility audit
- 📱 Responsive testing

## Step 9: Review Validation Reports

Check the reports:

```bash
cat generated/reports/validation-summary.md
```

View visual diffs:
```bash
open generated/reports/visual-diffs/
```

## Step 10: Auto-Fix Issues (Optional)

If validation found issues:

```bash
npm run auto-fix -- \
  --validation="generated/reports/validation-result.json" \
  --components="./generated"
```

## Common Workflows

### Generate Plan Only

Just want to see the implementation plan first?

```bash
npm run plan -- --figma-url="YOUR_FIGMA_URL"
```

### Skip Validation

Generate code without running validation:

```bash
npm run workflow -- \
  --figma-url="YOUR_FIGMA_URL" \
  --skip-validation
```

### Validate Only (No Code Generation)

Already have components? Just validate:

```bash
npm run validate -- \
  --plan="path/to/plan.json" \
  --url="http://localhost:3000"
```

### Use CSS Modules Instead of Tailwind

```bash
npm run workflow -- \
  --figma-url="YOUR_FIGMA_URL" \
  --styling="css-modules"
```

## Troubleshooting

### "Invalid Figma URL" Error

Make sure your URL looks like:
```
https://www.figma.com/file/ABC123/File-Name
```

Or with a specific node:
```
https://www.figma.com/file/ABC123/File-Name?node-id=123%3A456
```

### "Failed to fetch Figma file" Error

Check:
1. Your `FIGMA_ACCESS_TOKEN` is correct
2. You have access to the Figma file
3. The file URL is valid

### Validation Fails with "Cannot connect to localhost"

Make sure:
1. Your dev server is running
2. The URL matches your dev server
3. The component is actually rendered at that URL

### "Anthropic API Error"

Check:
1. Your `ANTHROPIC_API_KEY` is valid
2. You have API credits available
3. Your network can reach the Anthropic API

## Next Steps

- Read the [Architecture Guide](./ARCHITECTURE.md)
- Learn about [Customization](./CUSTOMIZATION.md)
- Set up [CI/CD Integration](./CI_CD.md)
- Explore [Advanced Features](./ADVANCED.md)

## Need Help?

- Check the [FAQ](./FAQ.md)
- Read the [API Documentation](./API.md)
- Open an issue on GitHub
