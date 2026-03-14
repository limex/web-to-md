# Single source of truth: update only this line to upgrade Playwright
ARG PW_VERSION=1.58.2

FROM mcr.microsoft.com/playwright:v${PW_VERSION}-jammy

# Re-declare ARG so it's available after FROM
ARG PW_VERSION

WORKDIR /app

# Install Node deps first (better layer caching)
COPY package*.json ./
# Install deps, then pin playwright to the exact version this image was built for
RUN npm ci && npm install playwright@${PW_VERSION} --no-save

# Copy source and compile TypeScript
COPY tsconfig.json ./
COPY src/ ./src/
RUN npx tsc

ENTRYPOINT ["node", "dist/index.js"]
