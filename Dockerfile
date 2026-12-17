FROM node:24-alpine

WORKDIR /app

# 食单零第三方依赖，只需要 Node 本身，不用执行 npm install。
COPY package.json server.js ./
COPY src ./src
COPY public ./public

ENV NODE_ENV=production \
    PORT=5188 \
    MENU_HOST=0.0.0.0 \
    MENU_DATA_FILE=/data/menu.json \
    SHIDAN_PUBLIC_DEMO=1

RUN mkdir -p /data && chown -R node:node /data /app
USER node
VOLUME ["/data"]
EXPOSE 5188

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5188)+'/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"

# 默认是公开体验模式：共享菜库、不开放 AI 设置。挂载 /data 可保留访客改动。
CMD ["node", "server.js", "--no-open", "--no-runtime", "--host", "0.0.0.0", "--port", "5188", "--public-demo"]

