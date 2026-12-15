FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json ./
COPY src ./src
ENV PRICES_DB_PATH=/data/prices.db APP_DB_PATH=/data/spaepp.db PORT=8081
VOLUME /data
EXPOSE 8081
USER node
CMD ["node", "--no-warnings=ExperimentalWarning", "src/index.js"]
