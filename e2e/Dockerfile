# Версия образа должна совпадать с версией @playwright/test в package.json.
FROM mcr.microsoft.com/playwright:v1.63.0-noble
WORKDIR /e2e
ENV CI=1
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
CMD ["npx","playwright","test"]
