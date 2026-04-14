/**
 * Cloudflare Worker entry point for the pdf-renderer container.
 * The PdfRenderer class extends Container and proxies HTTP requests
 * to the Node.js server running inside Docker on port 8080.
 */

import { Container } from 'cloudflare:workers'

interface Env {
  PDF_RENDERER: DurableObjectNamespace<PdfRenderer>
}

export class PdfRenderer extends Container {
  defaultPort = 8080
  sleepAfter = '30s'

  override onStart(): void {
    console.info('PdfRenderer container starting')
  }

  override onStop(): void {
    console.info('PdfRenderer container stopping')
  }

  override onError(error: unknown): Response {
    console.error('PdfRenderer container error:', error)
    return Response.json({ error: 'Container error', details: String(error) }, { status: 502 })
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const id = env.PDF_RENDERER.idFromName('pdf-renderer')
    const stub = env.PDF_RENDERER.get(id)
    return stub.fetch(request)
  },
}
