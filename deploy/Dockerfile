# docker build -t liskra . && docker run -p 8080:80 liskra
FROM nginx:alpine
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/liskra.conf
COPY public/ /var/www/liskra/
