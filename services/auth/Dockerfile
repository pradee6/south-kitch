FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY *.js ./
RUN mkdir -p /data/docs && chown -R node:node /data
USER node
EXPOSE 3000
CMD ["node", "server.js"]
