FROM node:22-slim AS base

RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# Install root dependencies
COPY package.json pnpm-lock.yaml ./
COPY services/pdf-renderer/package.json ./services/pdf-renderer/
RUN pnpm install --frozen-lockfile

# Copy source
COPY . .

# Build
RUN pnpm build

EXPOSE 3000

CMD ["node", ".output/server/index.mjs"]
