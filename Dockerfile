FROM node:20-slim
ENV FEEGA_TELEMETRY=0 DO_NOT_TRACK=1
RUN npm install -g feega
ENTRYPOINT ["feega", "mcp"]
