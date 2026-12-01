# ═══════════════════════════════════════════════════════
# CloudPanel Backend — Django + Celery
# ═══════════════════════════════════════════════════════
FROM python:3.12-slim AS access-exporter-build

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    default-jdk-headless \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /tmp/access-exporter
RUN mkdir -p lib classes \
    && download_jar() { \
        path="$1"; out="$2"; \
        curl -fsSL --http1.1 --retry 5 --retry-delay 3 --retry-all-errors "https://repo.maven.apache.org/maven2/${path}" -o "${out}" \
        || curl -fsSL --http1.1 --retry 5 --retry-delay 3 --retry-all-errors "https://repo1.maven.org/maven2/${path}" -o "${out}"; \
    } \
    && download_jar "com/healthmarketscience/jackcess/jackcess/4.0.7/jackcess-4.0.7.jar" "lib/jackcess.jar" \
    && download_jar "org/apache/commons/commons-lang3/3.10/commons-lang3-3.10.jar" "lib/commons-lang3.jar" \
    && download_jar "commons-logging/commons-logging/1.2/commons-logging-1.2.jar" "lib/commons-logging.jar" \
    && download_jar "com/fasterxml/jackson/core/jackson-core/2.17.3/jackson-core-2.17.3.jar" "lib/jackson-core.jar" \
    && download_jar "com/fasterxml/jackson/core/jackson-databind/2.17.3/jackson-databind-2.17.3.jar" "lib/jackson-databind.jar" \
    && download_jar "com/fasterxml/jackson/core/jackson-annotations/2.17.3/jackson-annotations-2.17.3.jar" "lib/jackson-annotations.jar"

COPY apps/settings/access_exporter/AccessExporter.java apps/settings/access_exporter/AccessUserFile.java ./
RUN javac -encoding UTF-8 -cp "lib/*" -d classes AccessExporter.java AccessUserFile.java

FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

# System dependencies for mysqlclient + Pillow + healthchecks
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    pkg-config \
    default-libmysqlclient-dev \
    default-mysql-client \
    default-jre-headless \
    netcat-openbsd \
    curl \
    dos2unix \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt .
RUN pip install --upgrade pip && pip install -r requirements.txt

COPY --from=access-exporter-build /tmp/access-exporter/classes /opt/access-exporter/classes
COPY --from=access-exporter-build /tmp/access-exporter/lib /opt/access-exporter/lib

# Copy application code
COPY . .

# Convert Windows line endings to LF and make entrypoint executable
RUN dos2unix entrypoint.sh && chmod +x entrypoint.sh

# Create static / media dirs
RUN mkdir -p /app/staticfiles /app/media

EXPOSE 8000

# Set entrypoint script to execute startup tasks
ENTRYPOINT ["bash", "/app/entrypoint.sh"]

# Default command passed as arguments ($@) to entrypoint.sh
CMD ["daphne", "-b", "0.0.0.0", "-p", "8000", "server.asgi:application"]
