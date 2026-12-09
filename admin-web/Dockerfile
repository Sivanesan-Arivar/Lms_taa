# Self-contained image: the build context is this folder only.
#   docker build -t lms/portal .
# Nothing outside this folder is needed, so this portal builds and deploys on its own.

FROM node:24-alpine AS build
WORKDIR /app

# Manifests first, so the dependency layer is reused until package.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Public values only: anything passed here ends up readable in the browser bundle.
ARG VITE_API_URL=http://localhost:4000
ENV VITE_API_URL=$VITE_API_URL
# The public welcome website: where its login page and the "View website" link are.
ARG VITE_WELCOME_URL=http://localhost:5170
ENV VITE_WELCOME_URL=$VITE_WELCOME_URL

RUN npm run build


FROM nginx:stable-alpine AS runtime
# The same public API address the bundle was built with goes into the Content-Security-Policy.
# The nginx image fills ${API_ORIGIN} into the template at start-up; override it at run time
# only together with a rebuild for a different API address.
ARG VITE_API_URL=http://localhost:4000
ENV API_ORIGIN=$VITE_API_URL
ARG VITE_WELCOME_URL=http://localhost:5170
ENV WELCOME_ORIGIN=$VITE_WELCOME_URL
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1/healthz > /dev/null || exit 1
