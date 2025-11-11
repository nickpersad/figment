# Build stage
FROM node:20-alpine AS builder

WORKDIR /app

# Copy package files
COPY package*.json ./
COPY tsconfig.json ./

# Install dependencies
RUN npm ci

# Copy source code
COPY src/ ./src/

# Build
RUN npm run build

# Production stage
FROM node:20-alpine

WORKDIR /app

# Install playwright dependencies
RUN apk add --no-cache \
    chromium \
    firefox \
    webkit2gtk \
    gstreamer \
    gst-plugins-base \
    gst-plugins-good \
    gst-libav

# Copy package files
COPY package*.json ./

# Install production dependencies only
RUN npm ci --only=production

# Copy built files from builder
COPY --from=builder /app/dist ./dist

# Copy necessary files
COPY .env.example .env.example

# Set environment
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/usr/lib

# Create directories
RUN mkdir -p /app/generated /app/logs /app/docs

# Expose port (if needed for dev server)
EXPOSE 5173

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
  CMD node -e "console.log('healthy')" || exit 1

# Run CLI
ENTRYPOINT ["node", "dist/cli.js"]
CMD ["--help"]
