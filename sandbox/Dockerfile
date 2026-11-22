FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends gcc g++ default-jdk-headless && rm -rf /var/lib/apt/lists/* \
    && groupadd -g 1000 sandbox && useradd -u 1000 -g 1000 -M sandbox
COPY --chmod=0444 runner.py /runner.py
USER 1000:1000
WORKDIR /work
ENTRYPOINT ["python", "/runner.py"]
