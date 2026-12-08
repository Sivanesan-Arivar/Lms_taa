# Self-contained image: the build context is this folder only.
#   docker build -t lms/api .
# The same image runs the API and the one-shot `migrate` job.

FROM node:24-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

# Manifests first, so the dependency layer is reused until package.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build


FROM node:24-alpine AS runtime
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY prisma.config.ts ./
COPY prisma ./prisma
RUN npx prisma generate

COPY --from=build /app/dist ./dist

# Uploaded media is mounted here from persistent storage; nothing is baked into the image.
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads
USER node

ENV PORT=4000
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=10s --retries=5 \
  CMD wget -qO- "http://127.0.0.1:${PORT}/api/v1/health" > /dev/null || exit 1

CMD ["node", "dist/index.js"]
