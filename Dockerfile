FROM node:20-alpine

RUN apk add --no-cache wget openssl

WORKDIR /app

COPY package.json ./
RUN npm install

COPY . .

# Tải face-api.js và models về local + tạo self-signed cert
RUN wget -q -O public/face-api.min.js "https://cdn.jsdelivr.net/npm/face-api.js@0.22.2/dist/face-api.min.js" && \
    node scripts/download-models.js && \
    mkdir -p certs && \
    openssl req -x509 -nodes -days 3650 -newkey rsa:2048 \
      -keyout certs/key.pem -out certs/cert.pem \
      -subj "/CN=face-attendance"

EXPOSE 3000 3443

CMD ["node", "server.js"]
