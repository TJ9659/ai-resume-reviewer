import { Injectable } from '@angular/core';

type PdfJs = typeof import('pdfjs-dist');

const WORKER_URL = '/pdfjs/pdf.worker.min.mjs';
const STANDARD_FONTS_URL = '/pdfjs/standard_fonts/';
const MAX_PIXEL_RATIO = 2;

@Injectable({ providedIn: 'root' })
export class PdfRendererService {
  private pdfjs?: Promise<PdfJs>;

  async renderPages(blob: Blob, width: number): Promise<HTMLCanvasElement[]> {
    const pdfjs = await this.load();
    const data = new Uint8Array(await blob.arrayBuffer());
    const loadingTask = pdfjs.getDocument({ data, standardFontDataUrl: STANDARD_FONTS_URL });
    const pdf = await loadingTask.promise;
    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
    const canvases: HTMLCanvasElement[] = [];

    try {
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
        const page = await pdf.getPage(pageNumber);
        const scale = width / page.getViewport({ scale: 1 }).width;
        const viewport = page.getViewport({ scale: scale * pixelRatio });

        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${width}px`;
        canvas.className = 'block bg-white shadow-sm';

        await page.render({ canvas, viewport }).promise;
        canvases.push(canvas);
      }
    } finally {
      await loadingTask.destroy();
    }

    return canvases;
  }

  private load() {
    this.pdfjs ??= import('pdfjs-dist').then((pdfjs) => {
      pdfjs.GlobalWorkerOptions.workerSrc = WORKER_URL;
      return pdfjs;
    });
    return this.pdfjs;
  }
}
