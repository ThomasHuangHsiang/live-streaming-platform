FROM node:24-slim
RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx prisma generate
EXPOSE 3000
# 啟動前先把資料庫結構更新到最新
CMD ["sh", "-c", "npx prisma migrate deploy && node src/index.js"]