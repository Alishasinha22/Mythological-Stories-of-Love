/* ==========================================================================
   pdf-render.js
   Thin wrapper around PDF.js. Responsible ONLY for:
     - loading a PDF document
     - reading page dimensions
     - rendering a single page to a canvas / data URL at a given scale
   No flipbook or UI logic lives here, so this file can be reused by any
   future reading feature that needs raw PDF pages as images.
   ========================================================================== */

const PdfRender = (() => {

  // Point PDF.js at its worker script (same version as the CDN build in read.html).
  if (window["pdfjsLib"]) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
  }

  /**
   * Load a PDF document from a URL.
   * @param {string} url
   * @param {(loaded:number, total:number)=>void} [onProgress]
   * @returns {Promise<PDFDocumentProxy>}
   */
  async function loadDocument(url, onProgress) {
    const loadingTask = pdfjsLib.getDocument(url);
    if (onProgress) {
      loadingTask.onProgress = (p) => onProgress(p.loaded, p.total || p.loaded);
    }
    return loadingTask.promise;
  }

  /**
   * Get the natural width/height (at scale 1) of a page, cheaply,
   * without rendering pixels. Used to size the book before drawing anything.
   */
  async function getPageSize(pdfDoc, pageNumber) {
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    return { width: viewport.width, height: viewport.height };
  }

  /**
   * Render one PDF page to a canvas and return it as a data URL.
   * @param {PDFDocumentProxy} pdfDoc
   * @param {number} pageNumber 1-indexed
   * @param {number} scale render scale (higher = sharper, slower)
   * @returns {Promise<string>} data URL (image/jpeg)
   */
  async function renderPageToDataUrl(pdfDoc, pageNumber, scale) {
    const page = await pdfDoc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement("canvas");
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const ctx = canvas.getContext("2d");

    await page.render({ canvasContext: ctx, viewport }).promise;

    // JPEG keeps memory/size down for illustrated storybook pages;
    // quality 0.86 is a reasonable balance of clarity vs. performance.
    const dataUrl = canvas.toDataURL("image/jpeg", 0.86);

    // Release canvas memory as soon as possible.
    canvas.width = 0;
    canvas.height = 0;

    return dataUrl;
  }

  /**
   * Pick a sensible render scale based on how large the page will actually
   * appear on screen, so we never render far more pixels than will be shown.
   * @param {number} targetCssWidth width the page will be displayed at, in CSS px
   * @param {number} pdfPageWidth natural PDF page width at scale 1
   * @param {number} [quality] 1 = standard, up to ~2 for "high" tier
   */
  function computeScale(targetCssWidth, pdfPageWidth, quality = 1) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const raw = (targetCssWidth / pdfPageWidth) * dpr * quality;
    // Clamp so we never render absurdly small or large.
    return Math.max(0.4, Math.min(raw, 3));
  }

  return { loadDocument, getPageSize, renderPageToDataUrl, computeScale };
})();
