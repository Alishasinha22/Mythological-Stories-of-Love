/* ==========================================================================
   flipbook-reader.js

   Responsible for:
   - Reading the story slug from the URL
   - Looking up the story in STORIES
   - Loading the PDF through PdfRender
   - Rendering PDF pages into images
   - Creating the StPageFlip flipbook
   - Reader controls
   - Progress tracking
   - Zoom
   - Fullscreen
   - Remembering the last page
   - Graceful failure

   IMPORTANT:
   If anything fails while opening a story, the UI will NOT show an
   error message. The reader simply becomes a clean blue background.
   ========================================================================== */

(() => {
  "use strict";

  /* ========================================================================
     DOM REFERENCES
     ======================================================================== */

  const el = {
    stage: document.getElementById("reader-stage"),
    loading: document.getElementById("reader-loading"),
    book: document.getElementById("reader-book"),

    title: document.getElementById("reader-title"),
    subtitle: document.getElementById("reader-subtitle"),

    backLink: document.getElementById("reader-back-link"),

    prev: document.getElementById("reader-prev"),
    next: document.getElementById("reader-next"),

    zoomOut: document.getElementById("reader-zoom-out"),
    zoomIn: document.getElementById("reader-zoom-in"),

    fullscreen: document.getElementById("reader-fullscreen"),
    close: document.getElementById("reader-close"),

    progressBar: document.getElementById("reader-progress-bar"),
    progressTrack: document.querySelector(".reader-progress-track"),
    pageCounter: document.getElementById("reader-page-counter"),

    controls: document.querySelector(".reader-controls"),
    topbar: document.querySelector(".reader-topbar")
  };


  /* ========================================================================
     STATE
     ======================================================================== */

  const state = {
    story: null,

    pdfDoc: null,
    pageWidth: 0,
    pageHeight: 0,
    numPages: 0,

    pageFlip: null,

    currentPage: 0,

    zoom: 1,

    lowResImages: [],
    highResImages: {},

    lowResReady: false,

    failed: false
  };


  /* ========================================================================
     INITIAL DEBUG INFORMATION
     ======================================================================== */

  console.log("=== FLIPBOOK READER LOADED ===");
  console.log("PageFlip:", window.St?.PageFlip);
  console.log("STORIES:", window.STORIES);


  /* ========================================================================
     UTILITY: GET STORY SLUG
     ======================================================================== */

  function getStorySlug() {
    const params = new URLSearchParams(window.location.search);
    return params.get("story");
  }


  /* ========================================================================
     UTILITY: GET STORY
     ======================================================================== */

  function getStoryFromUrl() {
    const slug = getStorySlug();

    if (!slug) {
      throw new Error("No story slug was provided.");
    }

    if (!window.STORIES) {
      throw new Error("STORIES registry is unavailable.");
    }

    const story = window.STORIES[slug];

    if (!story) {
      throw new Error(`Story "${slug}" was not found.`);
    }

    return story;
  }


  /* ========================================================================
     STORY HEADER
     ======================================================================== */

  function updateStoryHeader() {
    if (!state.story) return;

    if (el.title) {
      el.title.textContent = state.story.title || "";
    }

    if (el.subtitle) {
      el.subtitle.textContent = state.story.subtitle || "";
    }

    if (el.backLink) {
      el.backLink.href = state.story.page || "index.html";
    }

    document.title =
      `${state.story.title || "Reading"} — Mythological Stories of Love`;
  }


  /* ========================================================================
     LOADING UI
     ======================================================================== */

  function showLoading() {
    state.failed = false;

    if (el.loading) {
      el.loading.hidden = false;
    }

    if (el.book) {
      el.book.hidden = true;
    }

    if (el.controls) {
      el.controls.classList.remove("reader-controls--hidden");
    }
  }


  function hideLoading() {
    if (el.loading) {
      el.loading.hidden = true;
    }
  }


  /* ========================================================================
     SILENT FAILURE HANDLER
     ========================================================================

     IMPORTANT:
     We intentionally DO NOT display an error screen.

     If something fails:
       - PDF is discarded
       - Flipbook is destroyed
       - Partial pages are removed
       - Loading indicator disappears
       - Controls disappear
       - Reader stage remains visible
       - Blue background remains

     The actual error is still logged to DevTools so you can debug it.
     ======================================================================== */

  function showSilentFailure(error) {
    state.failed = true;

    console.error("Flipbook failed to load:", error);

    /* Destroy PageFlip if it was partially created */
    try {
      if (state.pageFlip && typeof state.pageFlip.destroy === "function") {
        state.pageFlip.destroy();
      }
    } catch (destroyError) {
      console.error("Error while destroying PageFlip:", destroyError);
    }

    state.pageFlip = null;

    /* Clear PDF/book content */
    if (el.book) {
      el.book.innerHTML = "";
      el.book.hidden = true;
    }

    /* Remove loading indicator */
    hideLoading();

    /* Hide controls because there is no book to control */
    if (el.controls) {
      el.controls.classList.add("reader-controls--hidden");
    }

    /* Keep the reader stage visible */
    if (el.stage) {
      el.stage.hidden = false;

      /*
         Remove any accidental content while preserving the stage itself.
      */
      const children = Array.from(el.stage.children);

      children.forEach((child) => {
        if (child !== el.book && child !== el.loading) {
          child.remove();
        }
      });
    }
  }


  /* ========================================================================
     PDF LOADING
     ======================================================================== */

  async function loadPdf() {
    if (!state.story || !state.story.pdf) {
      throw new Error("This story does not have a PDF path.");
    }

    console.log("Loading PDF:", state.story.pdf);

    state.pdfDoc = await PdfRender.loadDocument(
      state.story.pdf,
      (loaded, total) => {
        if (!total) return;

        const percentage = Math.round((loaded / total) * 100);

        console.log(`PDF loading: ${percentage}%`);
      }
    );

    if (!state.pdfDoc) {
      throw new Error("PDF document could not be loaded.");
    }

    state.numPages = state.pdfDoc.numPages;

    if (!state.numPages || state.numPages < 1) {
      throw new Error("PDF contains no pages.");
    }

    console.log("PDF loaded successfully.");
    console.log("Number of pages:", state.numPages);

    const size = await PdfRender.getPageSize(
      state.pdfDoc,
      1
    );

    state.pageWidth = size.width;
    state.pageHeight = size.height;

    console.log("PDF page size:", {
      width: state.pageWidth,
      height: state.pageHeight
    });
  }


  /* ========================================================================
     DETERMINE DISPLAY WIDTH
     ======================================================================== */

  function getTargetPageWidth() {
    if (!el.stage) {
      return 700;
    }

    const stageWidth = el.stage.clientWidth || window.innerWidth;

    /*
      Leave some room around the book.

      On mobile:
        use almost the entire screen.

      On desktop:
        use a comfortable reading width.
    */

    if (stageWidth <= 600) {
      return Math.max(280, stageWidth - 30);
    }

    return Math.min(760, stageWidth - 100);
  }


  /* ========================================================================
     RENDER ALL PDF PAGES
     ======================================================================== */

  async function renderAllPages(scale, qualityLabel = "standard") {
    if (!state.pdfDoc) {
      throw new Error("PDF document is not loaded.");
    }

    const images = [];

    console.log(
      `Rendering ${state.numPages} pages (${qualityLabel})...`
    );

    for (let pageNumber = 1; pageNumber <= state.numPages; pageNumber++) {
      const image = await PdfRender.renderPageToDataUrl(
        state.pdfDoc,
        pageNumber,
        scale
      );

      if (!image) {
        throw new Error(
          `Page ${pageNumber} could not be rendered.`
        );
      }

      images.push(image);

      console.log(
        `Rendered page ${pageNumber}/${state.numPages}`
      );
    }

    return images;
  }


  /* ========================================================================
     PAGE FLIP INITIALIZATION
     ======================================================================== */

  function initPageFlip(images) {
    if (!el.book) {
      throw new Error("reader-book element was not found.");
    }

    if (!images || images.length === 0) {
      throw new Error("No page images were generated.");
    }

    /*
      page-flip 2.0.7 browser bundle exposes:

          window.St.PageFlip
    */

    const PageFlipCtor = window.St?.PageFlip;

    if (!PageFlipCtor) {
      throw new Error(
        "PageFlip library was not loaded. window.St.PageFlip is unavailable."
      );
    }

    console.log("Creating PageFlip instance...");

    /* Clear any previous instance */
    el.book.innerHTML = "";

    /*
      Determine a sensible size for the book.
    */

    const targetWidth = getTargetPageWidth();

    const ratio =
      state.pageHeight / state.pageWidth;

    const pageWidth = Math.max(
      280,
      Math.round(targetWidth / 2)
    );

    const pageHeight = Math.round(
      pageWidth * ratio
    );

    console.log("PageFlip dimensions:", {
      pageWidth,
      pageHeight
    });

    state.pageFlip = new PageFlipCtor(el.book, {
      width: pageWidth,
      height: pageHeight,

      size: "stretch",

      minWidth: 280,
      maxWidth: 1200,

      minHeight: 350,
      maxHeight: 1600,

      drawShadow: true,
      flippingTime: 700,

      usePortrait: true,

      startPage: 0,

      autoSize: true,

      maxShadowOpacity: 0.35,

      showCover: false,

      mobileScrollSupport: true,

      swipeDistance: 30,

      clickEventForward: true,

      useMouseEvents: true,

      showPageCorners: true
    });

    /*
      Load the PDF-rendered images into PageFlip.
    */

    state.pageFlip.loadFromImages(images);

    /*
      Listen for page changes.
    */

    state.pageFlip.on("flip", (event) => {
      const pageIndex =
        typeof event.data === "number"
          ? event.data
          : state.pageFlip.getCurrentPageIndex();

      updateCurrentPage(pageIndex);
    });

    /*
      Handle initialization completion.
    */

    state.pageFlip.on("init", () => {
      console.log("PageFlip initialized.");
    });

    /*
      Handle flip errors.
    */

    state.pageFlip.on("changeState", (event) => {
      console.log(
        "PageFlip state:",
        event.data
      );
    });

    el.book.hidden = false;

    console.log("PageFlip initialized successfully.");
  }


  /* ========================================================================
     CURRENT PAGE
     ======================================================================== */

  function updateCurrentPage(pageIndex) {
    if (!state.pageFlip) return;

    const total = state.numPages;

    if (!total) return;

    state.currentPage = Math.max(
      0,
      Math.min(pageIndex, total - 1)
    );

    updatePageCounter();
    updateProgress();
    updateNavigationState();

    saveCurrentPage();

    /*
      Upgrade nearby pages in the background.

      Do not let this break the flipbook if high-resolution rendering fails.
    */

    upgradeAroundCurrentPage().catch((error) => {
      console.warn(
        "High-resolution page upgrade failed:",
        error
      );
    });
  }


  /* ========================================================================
     PAGE COUNTER
     ======================================================================== */

  function updatePageCounter() {
    if (!el.pageCounter) return;

    const current =
      Math.min(
        state.currentPage + 1,
        state.numPages
      );

    el.pageCounter.textContent =
      `Page ${current} / ${state.numPages}`;
  }


  /* ========================================================================
     PROGRESS BAR
     ======================================================================== */

  function updateProgress() {
    if (!el.progressBar || !state.numPages) {
      return;
    }

    const percentage =
      state.numPages <= 1
        ? 100
        : (state.currentPage / (state.numPages - 1)) * 100;

    const safePercentage =
      Math.max(0, Math.min(100, percentage));

    el.progressBar.style.width =
      `${safePercentage}%`;

    if (el.progressTrack) {
      el.progressTrack.setAttribute(
        "aria-valuenow",
        String(Math.round(safePercentage))
      );
    }
  }


  /* ========================================================================
     NAVIGATION STATE
     ======================================================================== */

  function updateNavigationState() {
    if (!state.pageFlip) return;

    const current =
      state.pageFlip.getCurrentPageIndex();

    const last =
      Math.max(0, state.numPages - 1);

    if (el.prev) {
      el.prev.disabled = current <= 0;
    }

    if (el.next) {
      el.next.disabled = current >= last;
    }
  }


  /* ========================================================================
     PAGE NAVIGATION
     ======================================================================== */

  function goPrevious() {
    if (!state.pageFlip || state.failed) return;

    try {
      state.pageFlip.flipPrev();
    } catch (error) {
      console.error(
        "Could not move to previous page:",
        error
      );
    }
  }


  function goNext() {
    if (!state.pageFlip || state.failed) return;

    try {
      state.pageFlip.flipNext();
    } catch (error) {
      console.error(
        "Could not move to next page:",
        error
      );
    }
  }


  /* ========================================================================
     SAVED PAGE
     ======================================================================== */

  function getStorageKey() {
    if (!state.story) return null;

    return `mythological-love-reader:${state.story.slug}`;
  }


  function saveCurrentPage() {
    const key = getStorageKey();

    if (!key) return;

    try {
      localStorage.setItem(
        key,
        String(state.currentPage)
      );
    } catch (error) {
      console.warn(
        "Could not save reading position:",
        error
      );
    }
  }


  function getSavedPage() {
    const key = getStorageKey();

    if (!key) {
      return 0;
    }

    try {
      const saved =
        parseInt(
          localStorage.getItem(key),
          10
        );

      if (
        Number.isFinite(saved) &&
        saved >= 0 &&
        saved < state.numPages
      ) {
        return saved;
      }
    } catch (error) {
      console.warn(
        "Could not restore reading position:",
        error
      );
    }

    return 0;
  }


  /* ========================================================================
     RESTORE SAVED PAGE
     ======================================================================== */

  function restoreSavedPage() {
    if (!state.pageFlip) return;

    const savedPage = getSavedPage();

    if (
      savedPage > 0 &&
      savedPage < state.numPages
    ) {
      try {
        state.pageFlip.flip(savedPage);

        state.currentPage = savedPage;

        updatePageCounter();
        updateProgress();
        updateNavigationState();
      } catch (error) {
        console.warn(
          "Could not restore saved page:",
          error
        );
      }
    }
  }


  /* ========================================================================
     HIGH QUALITY PAGE RENDERING
     ======================================================================== */

  async function upgradeSinglePage(pageNumber) {
    if (!state.pdfDoc) return;

    if (
      pageNumber < 1 ||
      pageNumber > state.numPages
    ) {
      return;
    }

    if (state.highResImages[pageNumber]) {
      return;
    }

    const targetWidth =
      getTargetPageWidth();

    const scale =
      PdfRender.computeScale(
        targetWidth,
        state.pageWidth,
        1.35
      );

    const dataUrl =
      await PdfRender.renderPageToDataUrl(
        state.pdfDoc,
        pageNumber,
        scale
      );

    if (!dataUrl) {
      return;
    }

    state.highResImages[pageNumber] =
      dataUrl;

    /*
      PageFlip does not always provide a simple
      "replace image" API, so we leave the high
      resolution cache available for future use.

      The initial rendered images remain stable.
    */
  }


  async function upgradeAroundCurrentPage() {
    if (
      !state.pdfDoc ||
      state.failed ||
      !state.lowResReady
    ) {
      return;
    }

    const current =
      state.currentPage + 1;

    const pagesToUpgrade = [
      current,
      current - 1,
      current + 1
    ];

    /*
      Remove duplicates and invalid pages.
    */

    const uniquePages =
      [...new Set(pagesToUpgrade)]
        .filter(
          (page) =>
            page >= 1 &&
            page <= state.numPages
        );

    /*
      Render sequentially to avoid
      overwhelming the browser on mobile.
    */

    for (const page of uniquePages) {
      if (state.failed) {
        return;
      }

      try {
        await upgradeSinglePage(page);
      } catch (error) {
        console.warn(
          `Could not upgrade page ${page}:`,
          error
        );
      }
    }
  }


  /* ========================================================================
     ZOOM
     ======================================================================== */

  function applyZoom() {
    if (!el.book) return;

    const zoom =
      Math.max(
        0.7,
        Math.min(1.6, state.zoom)
      );

    el.book.style.transform =
      `scale(${zoom})`;

    el.book.style.transformOrigin =
      "center center";
  }


  function zoomIn() {
    state.zoom =
      Math.min(
        1.6,
        state.zoom + 0.1
      );

    applyZoom();
  }


  function zoomOut() {
    state.zoom =
      Math.max(
        0.7,
        state.zoom - 0.1
      );

    applyZoom();
  }


  /* ========================================================================
     FULLSCREEN
     ======================================================================== */

  async function toggleFullscreen() {
    const target =
      el.stage || document.documentElement;

    try {
      if (!document.fullscreenElement) {
        await target.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.warn(
        "Fullscreen is not available:",
        error
      );
    }
  }


  /* ========================================================================
     CLOSE READER
     ======================================================================== */

  function closeReader() {
    if (state.story && state.story.page) {
      window.location.href =
        state.story.page;
    } else {
      window.location.href =
        "index.html#stories";
    }
  }


  /* ========================================================================
     RESIZE
     ======================================================================== */

  let resizeTimer = null;

  function handleResize() {
    clearTimeout(resizeTimer);

    resizeTimer = setTimeout(() => {
      if (!state.pageFlip || state.failed) {
        return;
      }

      /*
        PageFlip handles its own resizing when
        autoSize / stretch are enabled.

        We only re-apply our CSS zoom.
      */

      applyZoom();
    }, 150);
  }


  /* ========================================================================
     KEYBOARD CONTROLS
     ======================================================================== */

  function handleKeyboard(event) {
    if (state.failed) {
      return;
    }

    /*
      Don't hijack keyboard controls while
      typing into an input.
    */

    const target =
      event.target;

    if (
      target &&
      (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable
      )
    ) {
      return;
    }

    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        goPrevious();
        break;

      case "ArrowRight":
        event.preventDefault();
        goNext();
        break;

      case "+":
      case "=":
        event.preventDefault();
        zoomIn();
        break;

      case "-":
        event.preventDefault();
        zoomOut();
        break;

      case "Escape":
        if (document.fullscreenElement) {
          document.exitFullscreen().catch(() => {});
        }
        break;
    }
  }


  /* ========================================================================
     BUTTON EVENTS
     ======================================================================== */

  function bindEvents() {
    el.prev?.addEventListener(
      "click",
      goPrevious
    );

    el.next?.addEventListener(
      "click",
      goNext
    );

    el.zoomIn?.addEventListener(
      "click",
      zoomIn
    );

    el.zoomOut?.addEventListener(
      "click",
      zoomOut
    );

    el.fullscreen?.addEventListener(
      "click",
      toggleFullscreen
    );

    el.close?.addEventListener(
      "click",
      closeReader
    );

    window.addEventListener(
      "keydown",
      handleKeyboard
    );

    window.addEventListener(
      "resize",
      handleResize
    );
  }


  /* ========================================================================
     BUILD BOOK
     ======================================================================== */

  async function buildBook() {
    console.log("STEP 1: buildBook started");

    const targetWidth =
      getTargetPageWidth();

    const lowScale =
      PdfRender.computeScale(
        targetWidth,
        state.pageWidth,
        1
      );

    console.log(
      "STEP 2: lowScale =",
      lowScale
    );

    /*
      Render the initial pages.
      Keep the scale moderate so mobile devices
      don't run out of memory.
    */

    const lowResImages =
      await renderAllPages(
        lowScale,
        "standard"
      );

    console.log(
      "STEP 3: all PDF pages rendered =",
      lowResImages.length
    );

    state.lowResImages =
      lowResImages;

    console.log(
      "STEP 4: initializing PageFlip..."
    );

    initPageFlip(
      lowResImages
    );

    console.log(
      "STEP 5: PageFlip initialized"
    );

    state.lowResReady = true;

    /*
      Initial page state.
    */

    state.currentPage = 0;

    updatePageCounter();
    updateProgress();
    updateNavigationState();

    /*
      Restore previously saved page.
    */

    restoreSavedPage();

    /*
      Don't make high-resolution rendering
      part of the critical loading path.

      The flipbook is already usable.
    */

    upgradeAroundCurrentPage()
      .catch((error) => {
        console.warn(
          "Initial high-resolution upgrade failed:",
          error
        );
      });

    console.log(
      "STEP 6: book ready"
    );
  }


  /* ========================================================================
     MAIN INITIALIZATION
     ======================================================================== */

  async function init() {
    try {
      showLoading();

      /*
        Get story.
      */

      state.story =
        getStoryFromUrl();

      console.log(
        "Selected story:",
        state.story
      );

      /*
        Update title/subtitle.
      */

      updateStoryHeader();

      /*
        Load PDF.
      */

      await loadPdf();

      /*
        Build flipbook.
      */

      await buildBook();

      /*
        Hide loading only after the
        flipbook has successfully initialized.
      */

      hideLoading();

      /*
        Make sure book is visible.
      */

      if (el.book) {
        el.book.hidden = false;
      }

      /*
        Make sure controls are visible.
      */

      if (el.controls) {
        el.controls.classList.remove(
          "reader-controls--hidden"
        );
      }

      console.log(
        "=== FLIPBOOK READY ==="
      );

    } catch (error) {

      /*
        IMPORTANT:

        Nothing is displayed to the user.

        The reader simply becomes a blank blue
        background.

        The error remains available in DevTools.
      */

      showSilentFailure(error);
    }
  }


  /* ========================================================================
     START
     ======================================================================== */

  bindEvents();

  /*
    Wait until the DOM and external libraries
    have been loaded.
  */

  if (
    document.readyState === "loading"
  ) {
    document.addEventListener(
      "DOMContentLoaded",
      init,
      { once: true }
    );
  } else {
    init();
  }

})();