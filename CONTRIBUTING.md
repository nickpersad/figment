# Contributing to Figma-to-Code Workflow

Thank you for your interest in contributing! This document provides guidelines for contributing to the project.

## Development Setup

1. Fork the repository
2. Clone your fork:
```bash
git clone https://github.com/YOUR_USERNAME/figma-to-code-workflow.git
cd figma-to-code-workflow
```

3. Install dependencies:
```bash
npm install
```

4. Set up environment variables:
```bash
cp .env.example .env
# Edit .env with your API keys
```

5. Build the project:
```bash
npm run build
```

## Development Workflow

1. Create a new branch for your feature:
```bash
git checkout -b feature/your-feature-name
```

2. Make your changes

3. Run tests:
```bash
npm test
npm run lint
npm run build
```

4. Commit your changes:
```bash
git add .
git commit -m "feat: description of your feature"
```

5. Push to your fork:
```bash
git push origin feature/your-feature-name
```

6. Create a Pull Request

## Commit Convention

We use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat:` - New feature
- `fix:` - Bug fix
- `docs:` - Documentation changes
- `style:` - Code style changes (formatting, etc.)
- `refactor:` - Code refactoring
- `test:` - Adding or updating tests
- `chore:` - Maintenance tasks

Examples:
```
feat: add visual diff threshold configuration
fix: resolve accessibility checker color contrast bug
docs: update README with new CLI commands
```

## Code Style

- Use TypeScript for all new code
- Follow the existing code style
- Run `npm run format` before committing
- Ensure `npm run lint` passes
- Add JSDoc comments for public APIs

## Testing

- Write unit tests for new features
- Update existing tests when changing behavior
- Ensure all tests pass before submitting PR
- Aim for >80% code coverage

## Pull Request Guidelines

1. **Title**: Use conventional commit format
2. **Description**: Clearly describe what and why
3. **Tests**: Include relevant tests
4. **Documentation**: Update docs if needed
5. **Breaking Changes**: Clearly mark and explain

### PR Template

```markdown
## Description
Brief description of changes

## Type of Change
- [ ] Bug fix
- [ ] New feature
- [ ] Breaking change
- [ ] Documentation update

## Testing
Describe how you tested your changes

## Checklist
- [ ] Tests pass locally
- [ ] Linting passes
- [ ] Documentation updated
- [ ] Changelog updated (if needed)
```

## Project Structure

```
src/
├── mcps/           # MCP integrations
├── generators/     # Code generation
├── validators/     # Validation modules
├── workflows/      # Workflow orchestration
├── utils/          # Utilities
└── types/          # TypeScript types
```

## Adding New Features

### Adding a New Validator

1. Create file in `src/validators/`
2. Implement validator interface:
```typescript
export class MyValidator {
  async validate(...): Promise<ValidationResult> {
    // Implementation
  }
}
```

3. Integrate into validation workflow
4. Add tests
5. Update documentation

### Adding a New Generator

1. Create file in `src/generators/`
2. Implement generation logic
3. Add to generation workflow
4. Add tests
5. Update documentation

### Adding a New CLI Command

1. Add command in `src/cli.ts`:
```typescript
program
  .command('my-command')
  .description('Description')
  .action(async (options) => {
    // Implementation
  });
```

2. Add script to `package.json`
3. Update README
4. Add tests

## Documentation

When adding features, update:
- README.md - User-facing documentation
- docs/ - Detailed guides
- Code comments - JSDoc for public APIs
- CHANGELOG.md - Notable changes

## Questions?

- Open an issue for bugs or feature requests
- Start a discussion for questions
- Check existing issues and discussions first

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
