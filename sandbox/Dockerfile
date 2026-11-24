FROM python:3.12-slim-bookworm
# HTTPS avoids networks that block plain HTTP. Keep TLS/signature checks enabled.
# Fail on incomplete indexes and bound the entire download/install operation.
RUN sed -i 's|http://deb.debian.org|https://deb.debian.org|g' /etc/apt/sources.list.d/debian.sources \
    && timeout 600s sh -ec 'apt-get -o Acquire::Retries=1 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30 update --error-on=any && apt-get -o Acquire::Retries=1 -o Acquire::http::Timeout=30 -o Acquire::https::Timeout=30 install -y --no-install-recommends gcc g++ default-jdk-headless' \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 1000 sandbox && useradd -u 1000 -g 1000 -M sandbox
COPY --chmod=0444 runner.py /runner.py
USER 1000:1000
WORKDIR /work
ENTRYPOINT ["python", "/runner.py"]
