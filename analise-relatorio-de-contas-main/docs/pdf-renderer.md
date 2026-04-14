# PDF Renderer

The PDF renderer is a standalone microservice that converts PDF and office document pages into PNG images. This lets OpenAI's Vision model analyze documents page by page with high fidelity.

---

## Do I Need This?

- **Analyzing PDFs or office documents?** Yes — the renderer produces much better results than sending raw data
- **Only analyzing images (PNG, JPG, etc.)?** No — images are sent directly to OpenAI without the renderer
- **Not using AI features at all?** No

> **Without the renderer:** The app still works for browsing, user management, and viewing existing analyses. PDF analysis requires the renderer to convert pages to images.

---

## System Dependencies

The PDF renderer uses these tools internally:

| Tool | Purpose |
|------|---------|
| **ImageMagick** (`magick`) | Renders PDF pages as PNG images |
| **Ghostscript** | PDF support for ImageMagick |
| **LibreOffice** (headless) | Converts office formats (DOCX, XLSX, PPTX, CSV) to PDF before rendering |

**With Docker:** All dependencies are pre-installed in the container — no manual setup needed.

**Without Docker:** You need to install these on your machine. See [Local Setup (without Docker)](#local-setup-without-docker) below.

---

## Running with Docker (recommended)

If you're using `docker compose up` from the project root, the PDF renderer runs automatically as a separate container with all system dependencies pre-installed. No extra setup needed.

---

## Local Setup (without Docker)

### 1. Install system dependencies

**macOS:**

```bash
brew install imagemagick ghostscript
brew install --cask libreoffice
```

**Ubuntu/Debian:**

```bash
sudo apt-get install -y imagemagick ghostscript libreoffice-core libreoffice-calc libreoffice-writer libreoffice-impress fonts-liberation fonts-dejavu-core
```

You may also need to allow ImageMagick to process PDFs:

```bash
# Edit the ImageMagick policy file
sudo sed -i 's/<policy domain="coder" rights="none" pattern="PDF" \/>/<policy domain="coder" rights="read|write" pattern="PDF" \/>/g' /etc/ImageMagick-6/policy.xml
```

**Windows:** Install [ImageMagick](https://imagemagick.org/script/download.php#windows), [Ghostscript](https://ghostscript.com/releases/gsdnld.html), and [LibreOffice](https://www.libreoffice.org/download/download/). Make sure all three are in your system PATH.

### 2. Install and run

The renderer's dependencies are installed automatically by `pnpm install` in the project root (via the `postinstall` script).

```bash
# From the project root — starts both Nuxt + PDF renderer
pnpm dev
```

Or run just the renderer separately:

```bash
pnpm pdf-renderer:dev
```

It starts on **http://localhost:8080**.

### Verify it's running

```bash
curl http://localhost:8080/health
# Response: {"status":"ok"}
```

---

## How It Works

1. The main app receives a document upload (PDF, DOCX, XLSX, etc.)
2. When the user starts an analysis, the server reads the file from R2 storage
3. The server sends the file bytes to the renderer at `POST /render` with the document's Content-Type
4. For office formats, the renderer converts to PDF first via LibreOffice headless
5. ImageMagick + Ghostscript render each PDF page as a PNG image
6. The renderer returns an array of base64 PNG strings
7. The main app sends these images to OpenAI GPT-4o Vision for financial data extraction

---

## API

### `GET /health`

Health check endpoint.

**Response:** `{"status": "ok"}`

### `POST /render`

Convert a document to images.

**Query parameters:**
- `maxPages` (default: 10) — maximum number of pages to render
- `scale` (default: 1.5) — DPI scale factor (density = 100 * scale)

**Request:**
- Content-Type: `application/pdf`, or any supported office MIME type (e.g. `application/vnd.openxmlformats-officedocument.wordprocessingml.document`)
- Body: raw file binary data

**Supported formats:** PDF, DOCX, XLSX, PPTX, DOC, XLS, PPT, CSV, ODS, ODT, ODP

**Response:**
```json
{
  "pages": ["iVBORw0KGgo...", "iVBORw0KGgo..."],
  "pageCount": 42,
  "processedPages": 10
}
```

- `pages` — array of base64-encoded PNG images (without data URI prefix)
- `pageCount` — total number of pages in the document
- `processedPages` — number of pages actually rendered (capped by `maxPages`)

### Test with a PDF

```bash
curl -X POST http://localhost:8080/render \
  -H "Content-Type: application/pdf" \
  --data-binary @path/to/your/file.pdf
```

---

## Production Deployment

The renderer can be deployed as a Cloudflare Container:

```bash
pnpm --filter pdf-renderer deploy
```

After deployment, update the `NUXT_PDF_RENDERER_URL` environment variable in your NuxtHub dashboard to point to the deployed URL.

See the Cloudflare Container config in `services/pdf-renderer/wrangler.jsonc`.

---

## CLI Utility

There's also a CLI script for converting PDFs locally (useful for testing):

```bash
pnpm tsx scripts/pdf-to-images.ts path/to/file.pdf output-dir/
```

This saves each page as a PNG file in the output directory.
