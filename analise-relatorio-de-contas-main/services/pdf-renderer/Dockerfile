FROM node:22-slim

# Install ImageMagick, Ghostscript (for PDF rendering),
# and LibreOffice (for DOCX/XLSX/PPTX → PDF conversion)
RUN apt-get update && apt-get install -y --no-install-recommends \
    imagemagick \
    ghostscript \
    libreoffice-core \
    libreoffice-calc \
    libreoffice-writer \
    libreoffice-impress \
    fonts-liberation \
    fonts-dejavu-core \
    curl \
  && rm -rf /var/lib/apt/lists/*

# Allow ImageMagick to process PDFs (disabled by default in policy.xml)
RUN sed -i 's|<policy domain="coder" rights="none" pattern="PDF" />|<policy domain="coder" rights="read\|write" pattern="PDF" />|g' \
    /etc/ImageMagick-6/policy.xml 2>/dev/null || true

# Create a `magick` shim — Debian ships ImageMagick 6 (convert/identify)
# but the app expects the v7 `magick` unified CLI.
RUN printf '#!/bin/sh\ncase "$1" in\n  identify) shift; exec identify "$@" ;;\n  *) exec convert "$@" ;;\nesac\n' > /usr/local/bin/magick \
    && chmod +x /usr/local/bin/magick

WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install --production

# Copy application code
COPY src/ ./src/
COPY tsconfig.json ./

# Build TypeScript
RUN npx tsx --version > /dev/null

EXPOSE 8080

CMD ["npx", "tsx", "src/server.ts"]
