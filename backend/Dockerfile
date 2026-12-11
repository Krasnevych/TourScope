FROM node:24-alpine
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json
COPY frontend/package.json ./frontend/package.json
COPY shared/package.json ./shared/package.json
RUN npm ci --ignore-scripts
COPY backend ./backend
COPY shared ./shared
COPY data ./data
RUN npm run build -w shared && npm run build -w backend
ENV FLOWTRIP_ROOT=/workspace
CMD ["node","backend/dist/main.js"]
