# Self-contained image: the build context is this folder only.
#   docker build -t lms/welcome-web .
# The public welcome website and its login page. It reads its content from the API and signs
# students and guardians in through the API; it never talks to the database.

FROM node:24-alpine AS build
WORKDIR /app

# Manifests first, so the dependency layer is reused until package.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

# Public values only: the address of the API, and of the portals users are sent to.
ARG VITE_API_URL=http://localhost:4000
ARG VITE_ADMIN_URL=http://localhost:5173
ARG VITE_STUDENT_URL=http://localhost:5174
ARG VITE_GUARDIAN_URL=http://localhost:5175
# This website's own public address: the share image in index.html needs a full address.
ARG VITE_WELCOME_URL=http://localhost:5170
ENV VITE_API_URL=$VITE_API_URL \
    VITE_ADMIN_URL=$VITE_ADMIN_URL \
    VITE_STUDENT_URL=$VITE_STUDENT_URL \
    VITE_GUARDIAN_URL=$VITE_GUARDIAN_URL \
    VITE_WELCOME_URL=$VITE_WELCOME_URL

RUN npm run build


FROM nginx:stable-alpine AS runtime
# The same public API address the bundle was built with goes into the Content-Security-Policy,
# and the site's own public address into robots.txt and sitemap.xml. The nginx image fills
# ${API_ORIGIN} and ${SITE_ORIGIN} into the template at start-up.
ARG VITE_API_URL=http://localhost:4000
ARG VITE_WELCOME_URL=http://localhost:5170
ENV API_ORIGIN=$VITE_API_URL \
    SITE_ORIGIN=$VITE_WELCOME_URL
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1/healthz > /dev/null || exit 1
