# Build context: repository root (see .github/workflows/server-image.yml)

# 1) Web version of the app, served by the backend for desktop access
FROM node:22-alpine AS web
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/ ./
RUN npx expo export -p web

# 2) Backend
FROM node:22-alpine
WORKDIR /srv
ENV NODE_ENV=production
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev
COPY server/src ./src
COPY --from=web /app/dist ./web
ENV DB_PATH=/data/spaepp.db PORT=8080 WEB_DIR=/srv/web
RUN mkdir -p /data && chown node:node /data
VOLUME /data
EXPOSE 8080
# Startet als root, übergibt /data an "node" und läuft dann ohne root-Rechte (src/droproot.js).
# So klappt es auch, wenn Docker den data-Ordner auf TrueNAS als root anlegt.
CMD ["node", "--no-warnings=ExperimentalWarning", "src/index.js"]
