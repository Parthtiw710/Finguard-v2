# Build stage
FROM oven/bun:alpine AS builder
ARG VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
WORKDIR /app
COPY package.json ./
RUN bun install
COPY . .
RUN bun run build

# Production stage
FROM oven/bun:alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080
COPY --from=builder /app/.output ./.output

CMD ["bun", ".output/server/index.mjs"]
