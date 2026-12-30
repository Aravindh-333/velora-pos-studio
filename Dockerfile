FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY client client
COPY shared shared
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production TRUST_PROXY=1
COPY package*.json ./
RUN npm ci --omit=dev
COPY server server
COPY shared shared
COPY --from=build /app/client/dist client/dist
USER node
EXPOSE 4000
CMD ["node", "server/src/index.js"]
