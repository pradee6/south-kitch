FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
# copy every page, script, style and image in this folder (see .dockerignore)
COPY . /usr/share/nginx/html/
EXPOSE 80
