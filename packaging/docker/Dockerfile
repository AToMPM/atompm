# Build this from the root of the repository:
#     docker build -t atompm -f packaging/docker/Dockerfile .

FROM node:24-trixie-slim

RUN apt-get update && \
    apt-get install -y --no-install-recommends python3 python3-venv && \
    rm -rf /var/lib/apt/lists/*

WORKDIR /opt/atompm

# Debian does not allow pip to install outside a virtual environment
ENV PATH="/opt/venv/bin:$PATH"
COPY mt/requirements.txt mt/
RUN python3 -m venv /opt/venv && \
    pip install --no-cache-dir -r mt/requirements.txt

COPY package.json package-lock.json ./
RUN npm install --omit=dev

COPY . .

# The export plugins write here, also when the container runs as another user
RUN mkdir -p exported_to_ecore && chmod -R a+rwX exported_to_*

EXPOSE 8124

CMD ["bash", "packaging/docker/run_AToMPM_local.sh"]
