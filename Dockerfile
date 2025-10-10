# Build stage
FROM node:20-alpine AS builder

# Install npm
RUN npm install -g npm

# Set working directory
WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Copy scripts directory (needed for postinstall)
COPY scripts/ ./scripts/

# Install all dependencies (including dev dependencies for building)
RUN npm ci

# Run postinstall script to patch Copilot CLI
RUN npm run postinstall

# Copy source code
COPY src/ ./src/
COPY prisma/ ./prisma/
COPY tsconfig.json ./

# Generate Prisma client
RUN npm run db:generate

# Build TypeScript
RUN npm run build

# Runtime stage
FROM node:20-alpine AS runtime

# Install npm
RUN npm install -g npm

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create app directory
WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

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
CMD ["sh", "-c", "npm run db:migrate && node dist/index.js"]
