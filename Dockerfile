FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir data
COPY index.html privacy.html style.css script.js menu.js customization.js server.mjs mail.mjs postgres.mjs schema.sql schema.postgres.sql ./
COPY assets/ ./assets/

FROM debian:trixie-slim
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends ca-certificates libstdc++6 \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=10000
COPY --from=build /usr/local/bin/node /usr/local/bin/node
COPY --from=build --chown=65532:65532 /app/ /app/
USER 65532:65532
EXPOSE 10000
CMD ["node", "server.mjs"]
