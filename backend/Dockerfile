FROM docker:29-cli AS dockercli
FROM python:3.12-slim-bookworm AS api
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app
RUN groupadd -g 1000 app && useradd -u 1000 -g 1000 -M app
COPY requirements.txt constraints.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY --chown=app:app app ./app
COPY --chown=app:app alembic ./alembic
COPY --chown=app:app alembic.ini ./
USER app
CMD ["uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--no-proxy-headers"]

FROM api AS worker
COPY --from=dockercli /usr/local/bin/docker /usr/local/bin/docker
CMD ["python","-m","app.worker"]

FROM api AS test
USER root
COPY requirements-dev.txt ./
RUN pip install --no-cache-dir -r requirements-dev.txt
COPY --chown=app:app tests ./tests
ENV PYTEST_ADDOPTS="-p no:cacheprovider"
USER app
CMD ["python","-m","pytest","-q"]
