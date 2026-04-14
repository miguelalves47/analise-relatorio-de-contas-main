"""
Docling PDF Parser microservice — ML-based table extraction and OCR.

Endpoints:
  POST /extract  — accepts PDF binary, returns structured tables + text per page
  GET  /health   — health check
"""

from __future__ import annotations

import io
import logging
import time
from typing import Any

from docling.datamodel.base_models import DocumentStream, InputFormat
from docling.datamodel.pipeline_options import (
    PdfPipelineOptions,
    TableFormerMode,
    TableStructureOptions,
    TesseractOcrOptions,
)
from docling.document_converter import DocumentConverter, PdfFormatOption
from fastapi import FastAPI, File, Query, UploadFile
from fastapi.responses import JSONResponse
from pypdf import PdfReader, PdfWriter

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("docling-parser")

app = FastAPI(title="Docling PDF Parser", version="1.0.0")

# ── Pre-warm Docling converter at import time ──────────────────────────

_converter: DocumentConverter | None = None


def get_converter() -> DocumentConverter:
    """Lazy-initialize and cache the DocumentConverter (heavy model loading)."""
    global _converter
    if _converter is None:
        logger.info("Initializing Docling DocumentConverter (first request — loading models)...")
        t0 = time.perf_counter()

        ocr_options = TesseractOcrOptions(lang=["por", "eng"])

        pipeline_options = PdfPipelineOptions(
            do_ocr=True,
            ocr_options=ocr_options,
            do_table_structure=True,
            table_structure_options=TableStructureOptions(
                mode=TableFormerMode.ACCURATE,
            ),
        )

        _converter = DocumentConverter(
            format_options={
                InputFormat.PDF: PdfFormatOption(pipeline_options=pipeline_options),
            }
        )
        logger.info(f"Docling initialized in {time.perf_counter() - t0:.1f}s")

    return _converter


# ── Endpoints ──────────────────────────────────────────────────────────


@app.get("/health")
def health():
    return {"status": "ok", "service": "docling-parser"}


@app.post("/page-count")
async def page_count(file: UploadFile = File(...)):
    """Return the number of pages in a PDF without running ML inference."""
    content = await file.read()
    if not content:
        return JSONResponse(status_code=400, content={"error": "Empty file"})
    try:
        reader = PdfReader(io.BytesIO(content))
        return {"pageCount": len(reader.pages)}
    except Exception as e:
        logger.error(f"Failed to count PDF pages: {e}")
        return JSONResponse(status_code=422, content={"error": f"Could not read PDF: {str(e)}"})


@app.post("/extract")
async def extract(
    file: UploadFile = File(...),
    max_pages: int = Query(default=200, ge=1, le=500),
    pages: str = Query(default="", description="Comma-separated 1-indexed page numbers to process"),
):
    """
    Extract structured tables and text from a PDF.

    Query params:
      max_pages — maximum pages to process (default 200)
      pages     — comma-separated specific page numbers (e.g. "5,6,8").
                  When provided, only these pages are extracted from the PDF
                  BEFORE running the ML pipeline, drastically reducing processing time.

    Returns JSON:
    {
      "pages": [
        {
          "pageNumber": 1,
          "tables": [ { "headers": [...], "rows": [[...], ...] } ],
          "text": "full text of the page"
        }
      ],
      "metadata": { "pageCount": N, "processingTimeMs": N }
    }
    """
    t0 = time.perf_counter()

    content = await file.read()
    if not content:
        return JSONResponse(status_code=400, content={"error": "Empty file"})

    # Parse specific pages parameter
    requested_pages: list[int] = []
    if pages:
        requested_pages = sorted(set(
            int(p.strip()) for p in pages.split(",")
            if p.strip().isdigit() and int(p.strip()) >= 1
        ))

    # Pre-filter PDF to only include requested pages (much faster for ML processing)
    page_mapping: dict[int, int] = {}  # new sequential page → original page number
    if requested_pages:
        try:
            reader = PdfReader(io.BytesIO(content))
            total_pages = len(reader.pages)
            valid_pages = [p for p in requested_pages if p <= total_pages]

            if valid_pages:
                writer = PdfWriter()
                for i, pg_num in enumerate(valid_pages):
                    writer.add_page(reader.pages[pg_num - 1])
                    page_mapping[i + 1] = pg_num

                filtered_buf = io.BytesIO()
                writer.write(filtered_buf)
                content = filtered_buf.getvalue()
                max_pages = len(valid_pages)
                logger.info(
                    f"Pre-filtered PDF: {len(valid_pages)} pages from {total_pages} total "
                    f"(pages: {valid_pages})"
                )
            else:
                logger.warning(f"No valid pages in request (requested: {requested_pages}, total: {total_pages})")
        except Exception as e:
            logger.warning(f"Failed to pre-filter PDF pages: {e} — processing full PDF")
            page_mapping = {}

    converter = get_converter()

    try:
        source = DocumentStream(
            name=file.filename or "document.pdf",
            stream=io.BytesIO(content),
        )
        result = converter.convert(source)
    except Exception as e:
        logger.error(f"Docling conversion failed: {e}")
        return JSONResponse(
            status_code=422,
            content={"error": f"Document conversion failed: {str(e)}"},
        )

    doc = result.document

    # Build per-page output
    page_count = 0

    # Collect all text grouped by page (remapping to original page numbers if filtered)
    page_texts: dict[int, list[str]] = {}
    for item in doc.texts:
        for prov in item.prov:
            pg = prov.page_no
            if pg > max_pages:
                continue
            original_pg = page_mapping.get(pg, pg) if page_mapping else pg
            page_texts.setdefault(original_pg, []).append(item.text)
            if original_pg > page_count:
                page_count = original_pg

    # Collect tables grouped by page
    page_tables: dict[int, list[dict[str, Any]]] = {}
    for table in doc.tables:
        for prov in table.prov:
            pg = prov.page_no
            if pg > max_pages:
                continue
            original_pg = page_mapping.get(pg, pg) if page_mapping else pg
            if original_pg > page_count:
                page_count = original_pg

            table_data = _export_table(table)
            if table_data:
                page_tables.setdefault(original_pg, []).append(table_data)

    # Assemble per-page results — use original page numbers
    pages_list: list[dict[str, Any]] = []
    if page_mapping:
        output_pages = sorted(page_mapping.values())
    else:
        output_pages = list(range(1, min(page_count, max_pages) + 1))

    for pg_num in output_pages:
        texts = page_texts.get(pg_num, [])
        tables = page_tables.get(pg_num, [])
        pages_list.append(
            {
                "pageNumber": pg_num,
                "tables": tables,
                "text": "\n".join(texts) if texts else "",
            }
        )

    elapsed_ms = int((time.perf_counter() - t0) * 1000)
    logger.info(
        f"Processed {len(output_pages)} pages in {elapsed_ms}ms — "
        f"{sum(len(t) for t in page_tables.values())} tables found"
    )

    return {
        "pages": pages_list,
        "metadata": {
            "pageCount": page_count,
            "processedPages": len(pages_list),
            "processingTimeMs": elapsed_ms,
        },
    }


def _export_table(table) -> dict[str, Any] | None:
    """Convert a Docling TableItem to a simple headers + rows dict."""
    try:
        df = table.export_to_dataframe()
        if df.empty:
            return None

        headers = [str(c) for c in df.columns.tolist()]
        rows = []
        for _, row in df.iterrows():
            rows.append([str(v) if v is not None else "" for v in row.tolist()])

        return {"headers": headers, "rows": rows}
    except Exception as e:
        logger.warning(f"Failed to export table: {e}")
        # Fallback: try markdown export
        try:
            md = table.export_to_markdown()
            if md:
                return {"markdown": md, "headers": [], "rows": []}
        except Exception:
            pass
        return None


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8082)
