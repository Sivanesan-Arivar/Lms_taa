# Self-contained image: the build context is this folder only.
#   docker build -t lms/docs-site .
# The documentation website: static pages built by Docusaurus, served by nginx.
# The API reference comes from static/openapi.json, exported beforehand with `npm run openapi`.

FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Public address of the documentation site, for the sitemap and link previews.
ARG DOCS_URL=http://localhost:5180
ENV DOCS_URL=$DOCS_URL
RUN npm run build


FROM nginx:stable-alpine AS runtime
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/build /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1/healthz > /dev/null || exit 1
