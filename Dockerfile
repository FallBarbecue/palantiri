FROM node:22-alpine
# su-exec: başlangıçta veri klasörünün sahipliğini düzeltip uygulamayı yetkisiz "node" kullanıcısıyla çalıştırmak için
RUN apk add --no-cache su-exec
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev && npm cache clean --force
COPY . .
ENV DB_YOLU=/app/data/sohbet.db NODE_ENV=production
VOLUME ["/app/data"]
EXPOSE 3000
ENTRYPOINT ["/bin/sh", "/app/baslat.sh"]
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
