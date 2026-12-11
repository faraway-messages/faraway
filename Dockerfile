FROM node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:24-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f
WORKDIR /app
COPY --from=build /app/.output ./.output
ENV HOST=0.0.0.0 WORKFLOW_LOCAL_DATA_DIR=/data/workflow
CMD ["node", ".output/server/index.mjs"]
