FROM alpine:latest

RUN apk --no-cache add ca-certificates

WORKDIR /app

COPY server .
COPY ./web ./web

EXPOSE 8080

CMD ["./server"]
