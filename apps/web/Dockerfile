# Build the web app. The build context is the repository root, because the app
# depends on the workspace packages @chat/contracts and @chat/db.
FROM node:24-alpine

RUN npm install -g pnpm@10.29.1
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/messaging/package.json apps/messaging/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/db/package.json packages/db/package.json
RUN pnpm install --frozen-lockfile

COPY . .

ARG NEXT_PUBLIC_TRANSPORT=live
ARG NEXT_PUBLIC_MESSAGING_URL=ws://localhost:4000
ENV NEXT_PUBLIC_TRANSPORT=$NEXT_PUBLIC_TRANSPORT
ENV NEXT_PUBLIC_MESSAGING_URL=$NEXT_PUBLIC_MESSAGING_URL
RUN pnpm --filter web build

ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["pnpm", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
