# The messaging service runs TypeScript directly with tsx, so there is no build step.
# The build context is the repository root to include the workspace packages.
FROM node:24-alpine

RUN npm install -g pnpm@10.29.1
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/messaging/package.json apps/messaging/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/db/package.json packages/db/package.json
RUN pnpm install --frozen-lockfile

COPY . .

ENV NODE_ENV=production
WORKDIR /app/apps/messaging
EXPOSE 4000
CMD ["pnpm", "start"]
