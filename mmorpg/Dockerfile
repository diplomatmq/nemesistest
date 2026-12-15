FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY public ./public
COPY migrations ./migrations

ENV NODE_ENV=production
EXPOSE 9999
CMD ["node", "src/server.js"]
