FROM node:24-alpine
WORKDIR /app
COPY vps/package.json vps/package-lock.json ./
RUN npm ci --omit=dev
COPY vps/*.js vps/schema.sql ./
COPY *.js index.html style.css public/
COPY vps/config.js public/config.js
USER node
CMD ["node", "server.js"]
