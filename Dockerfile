FROM node:20-alpine

WORKDIR /app

# Copy only the package files first so Docker can cache the "npm ci" layer.
# Code changes then rebuild in seconds instead of reinstalling everything.
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

ENV NODE_ENV=production
EXPOSE 3000

# Run as the non-root "node" user that the official image provides.
USER node

CMD ["node", "src/server.js"]
