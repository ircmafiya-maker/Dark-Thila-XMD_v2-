FROM node:20-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 curl ffmpeg ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# yt-dlp (needs python3)
RUN curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp \
    -o /usr/local/bin/yt-dlp && chmod a+rx /usr/local/bin/yt-dlp

RUN npm install -g pnpm@10

WORKDIR /app

# Install deps first (better layer caching)
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY artifacts/api-server/package.json ./artifacts/api-server/
COPY artifacts/dark-thila-bot/package.json ./artifacts/dark-thila-bot/
COPY lib/api-spec/package.json ./lib/api-spec/
COPY lib/api-client-react/package.json ./lib/api-client-react/
COPY lib/api-zod/package.json ./lib/api-zod/
RUN pnpm install --frozen-lockfile

COPY . .

ENV BASE_PATH=/
RUN pnpm --filter @workspace/dark-thila-bot run build \
 && pnpm --filter @workspace/api-server run build

ENV NODE_ENV=production
ENV PORT=8080
RUN mkdir -p /app/artifacts/api-server/sessions
EXPOSE 8080

CMD ["node", "--enable-source-maps", "--max-old-space-size=350", "./artifacts/api-server/dist/index.mjs"]
