FROM node:26.15.0-alpine@sha256:df75aada7d777a1df91caffb68473c444bd6c9704280d878e6d66b4f638a58d3

# The base only carries ca-certificates-bundle, which still holds the eMudhra and
# Comodo AAA roots Mozilla removed; the ca-certificates package regenerates the store.
# The upgrade brings in fixes the base image does not have yet; the daily rebuild
# republishes only while the published image still has upgrades pending.
RUN apk upgrade --no-cache && apk add --no-cache ca-certificates

ENV NODE_ENV=production

EXPOSE 8000

WORKDIR /app

# Install production dependencies using the locked versions for reproducible builds,
# then remove npm itself: it is not needed at runtime, and its bundled packages are
# what image scanners report.
COPY package.json package-lock.json ./
RUN set -ex; \
    node --version; \
    npm ci --omit=dev; \
    npm cache clean --force; \
    rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Copy application files
COPY index.js settings.js ./
COPY views ./views

# Ensure the application directory is owned by an unprivileged user and run as that user
RUN chown -R 1000:1000 /app

USER 1000

CMD ["node", "index.js"]