# Build từ thư mục gốc của repo:  docker build -f nginx/Dockerfile .

FROM node:24-slim AS build
WORKDIR /app
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

FROM nginx:1.28-alpine
COPY nginx/nginx.conf nginx/locations.conf nginx/security-headers.conf /etc/nginx/
COPY nginx/cham.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
