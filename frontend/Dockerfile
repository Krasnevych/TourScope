FROM node:20-alpine

WORKDIR /workspace

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json

RUN npm ci

COPY frontend ./frontend
COPY shared ./shared

CMD ["sh", "-c", "npm run build -w shared && npm run dev -w frontend -- --host 0.0.0.0"]
