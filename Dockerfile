FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# The server uses only Node's own modules, so no dependencies travel to the final image.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATABASE=/data/forma.sqlite BACKUPS=/data/backups
COPY --from=build /app/package.json ./
COPY --from=build /app/dist dist
COPY --from=build /app/server server
COPY --from=build /app/scripts scripts
COPY --from=build /app/src/catalog.ts src/catalog.ts
RUN mkdir /data && chown node /data
USER node
EXPOSE 4173
CMD ["node", "server/index.ts"]
