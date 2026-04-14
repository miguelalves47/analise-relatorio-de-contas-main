FROM python:3.11-slim

# System deps for Docling OCR (Tesseract)
RUN apt-get update && apt-get install -y --no-install-recommends \
    libgl1 \
    libglib2.0-0 \
    curl \
    tesseract-ocr \
    tesseract-ocr-por \
    tesseract-ocr-eng \
    libleptonica-dev \
    libtesseract-dev \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Required by docling tesserocr engine to find language data files.
ENV TESSDATA_PREFIX=/usr/share/tesseract-ocr/5/tessdata

# Install Python dependencies (heavy — cached as Docker layer)
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt

# Copy application code
COPY main.py ./

EXPOSE 8082

# Verify critical dependencies are installed
RUN python -c "import tesserocr; print('Tesseract OCR OK')"
RUN python -c "from docling.document_converter import DocumentConverter; print('Docling import OK')"
RUN python -c "from pypdf import PdfReader; print('pypdf OK')"

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8082"]
