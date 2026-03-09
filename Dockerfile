FROM node:22-alpine
WORKDIR /app
COPY package.json tsconfig.json ./
RUN npm install
COPY src ./src
COPY .env.example ./
RUN npm run build
EXPOSE 8080
CMD ["npm", "start"]
