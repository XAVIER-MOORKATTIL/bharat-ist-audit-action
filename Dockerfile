# syntax=docker/dockerfile:1
# Multi-stage build for bharat-ist-audit
# Usage: docker build -t xaviermoorkattil/bharat-ist-audit .
#        docker run --rm xaviermoorkattil/bharat-ist-audit system-audit
#        docker run --rm xaviermoorkattil/bharat-ist-audit now
#        docker run --rm xaviermoorkattil/bharat-ist-audit system-audit --no-network

# ---- Build / Test Stage ----
FROM node:22-alpine AS build
WORKDIR /app
# Copy only package.json and source needed for test
COPY package.json ./
COPY index.js index.d.ts ./
COPY lib ./lib
COPY bin ./bin
COPY test ./test
# Run test suite (zero deps; no npm install needed)
RUN node --test --test-concurrency=1 test/core.test.js test/system-audit.test.js test/middleware-report.test.js test/cli.test.js

# ---- Runtime Stage ----
FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Copy production artifacts from build
COPY package.json ./
COPY index.js index.d.ts ./
COPY lib ./lib
COPY bin ./bin
# Non-root user
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
USER appuser
# Entrypoint passes args to CLI
ENTRYPOINT ["node", "bin/cli.js"]