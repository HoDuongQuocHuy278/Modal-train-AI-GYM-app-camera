# Stage 1: Build Vite React application
FROM node:22-alpine AS builder

WORKDIR /app

RUN apk update && apk upgrade --no-cache

COPY package*.json ./
RUN npm ci

COPY . .

# Vite embeds VITE_* variables at build time; default to same-origin Nginx reverse proxy paths in Docker
ARG VITE_API_BASE_URL=/api/v1
ARG VITE_AI_BASE_URL=/ai-api/api/v1
ARG VITE_API_TIMEOUT=15000
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_AI_BASE_URL=${VITE_AI_BASE_URL}
ENV VITE_API_TIMEOUT=${VITE_API_TIMEOUT}

RUN npm run build

# Stage 2: Production Nginx Server
FROM nginx:alpine AS runner

RUN apk update && apk upgrade --no-cache

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
