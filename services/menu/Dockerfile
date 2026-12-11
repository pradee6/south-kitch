FROM node:20-alpine

WORKDIR /app

COPY package.json ./

RUN npm install --omit=dev

COPY server.js logic.js ./

# Download AWS RDS CA certificate
RUN wget -q https://truststore.pki.rds.amazonaws.com/global/global-bundle.pem \
    -O /app/global-bundle.pem \
    && test -s /app/global-bundle.pem

RUN mkdir -p /data/uploads && chown -R node:node /data

USER node

EXPOSE 3000

CMD ["node", "server.js"]