# Blood Browser from the finished program, checked against its SHA-256. No compiler, well under a minute.
#   docker build -t blood-browser .
#   docker run --rm --init -p 127.0.0.1:9222:9222 -e BLOOD_BROWSER_TOKEN=secret blood-browser
# To compile it instead: packaging/source.Dockerfile
FROM ubuntu:24.04 AS fetch
# The release to fetch, or "latest". Named here so that Docker fetches a new one instead of taking its cached layer.
ARG VERSION=v0.1.1
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl
COPY install.sh /
RUN sh /install.sh --prefix /opt --version "$VERSION"

FROM ubuntu:24.04
# More scripts than these: --build-arg FONTS="fonts-noto-cjk fonts-noto-core"
ARG FONTS=""
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates fonts-dejavu-core fonts-liberation fonts-noto-color-emoji $FONTS \
    && rm -rf /var/lib/apt/lists/*
COPY --from=fetch /opt/bin/blood-browser /usr/local/bin/
COPY LICENSE THIRD-PARTY.md UNICODE-LICENSE.txt pkg/fonts/OFL.txt pkg/avif/NOTICE packaging/blood-notices.md /usr/share/doc/blood-browser/
COPY --chmod=755 packaging/docker-entrypoint.sh /usr/local/bin/
USER 65534:65534
ENV HOME=/tmp
EXPOSE 9222
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/9222"]
ENTRYPOINT ["docker-entrypoint.sh"]
