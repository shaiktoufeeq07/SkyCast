# ─── Stage 1: Dependencies ───────────────────────────────────────────────────
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# ─── Stage 2: Test dependencies (for CI) ──────────────────────────────────────
FROM node:20-alpine AS test-deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# ─── Stage 3: Test runner ─────────────────────────────────────────────────────
FROM test-deps AS test
WORKDIR /app
COPY --from=test-deps /app/node_modules ./node_modules
COPY . .
RUN npm run test:ci

# ─── Stage 4: Production image ────────────────────────────────────────────────
FROM node:20-alpine AS production
LABEL maintainer="SkyCast Team"
LABEL version="1.0.0"
LABEL description="SkyCast Real-Time Weather API"

WORKDIR /app

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs && \
    adduser -S skycast -u 1001

# Copy production deps and source
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=skycast:nodejs . .

# Remove dev files from image
RUN rm -rf tests/ coverage/ .env* docker-compose* monitoring/ *.md

# Use non-root user
USER skycast

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
    CMD wget -qO- http://localhost:3000/health || exit 1

CMD ["node", "src/server.js"]
