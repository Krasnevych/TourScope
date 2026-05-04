FROM node:20-alpine

WORKDIR /workspace

RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json
COPY prisma ./prisma

RUN npm ci && npx prisma generate --schema prisma/schema.prisma

COPY backend ./backend
COPY shared ./shared
COPY prisma ./prisma

CMD ["sh", "-c", "npm run build -w shared && npm run dev -w backend"]
