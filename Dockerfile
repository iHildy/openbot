# Build stage
FROM node:20-alpine AS builder

# Install pnpm
RUN npm install -g pnpm

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Install all dependencies (including dev dependencies for building)
RUN pnpm install --frozen-lockfile

# Run postinstall script to patch Copilot CLI
RUN pnpm run postinstall

# Copy source code
COPY src/ ./src/
COPY prisma/ ./prisma/
COPY tsconfig.json ./
COPY scripts/ ./scripts/

# Generate Prisma client
RUN pnpm db:generate

# Build TypeScript
RUN pnpm build

# Runtime stage
FROM node:20-alpine AS runtime

# Install pnpm
RUN npm install -g pnpm

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create app directory
WORKDIR /app

# Copy package files
COPY package.json pnpm-lock.yaml ./

# Copy Prisma files
COPY prisma/ ./prisma/

# Copy Copilot CLI configuration
COPY .copilot/ ./.copilot/

# Copy built application
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules ./node_modules

# Create non-root user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S botuser -u 1001

# Change ownership of app directory
RUN chown -R botuser:nodejs /app
USER botuser

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD node -e "process.exit(0)"

# Run database migrations and start the bot
ENTRYPOINT ["dumb-init", "--"]
CMD ["sh", "-c", "pnpm db:migrate && node dist/index.js"]
