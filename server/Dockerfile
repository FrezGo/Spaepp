FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV DB_PATH=/data/spaepp.db PORT=8080
VOLUME /data
EXPOSE 8080
USER node
CMD ["node", "--no-warnings=ExperimentalWarning", "src/index.js"]
