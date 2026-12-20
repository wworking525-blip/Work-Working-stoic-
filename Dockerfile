FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/public ./public
# NOTE: node:20-alpine does not include Python 3. Without installing python3,
# server.ts automatically falls back to its in-memory Node adaptive learning engine.
# Install python3 via `apk add --no-cache python3` if you need persistent SQLite execution.
COPY --from=builder /app/adaptive_learning.py ./
COPY --from=builder /app/firebase-applet-config.json ./
EXPOSE 3000
CMD ["node", "dist/server.mjs"]
