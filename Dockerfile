FROM python:3-alpine AS api

WORKDIR /app
COPY posts.json authors.json ./
COPY generate_latest_posts.py ./
RUN python generate_latest_posts.py

FROM nginx:alpine

COPY . /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=api /app/api/latest-posts.json /usr/share/nginx/html/api/latest-posts.json

EXPOSE 80