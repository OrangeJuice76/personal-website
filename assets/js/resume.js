import * as pdfjsLib from 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';

const loadingTask = pdfjsLib.getDocument('pdfs/resume.pdf');

loadingTask.promise.then(function (pdf) {
  const canvas = document.getElementById('resumepdf');
  if (!canvas) return;

  const context = canvas.getContext('2d');
  const wrap = canvas.parentElement; // pdf-wrap

  let linkLayer = wrap.querySelector('.pdf-link-layer');
  if (!linkLayer) {
      linkLayer = document.createElement('div');
      linkLayer.className = 'pdf-link-layer';
      wrap.appendChild(linkLayer);
  }

  const dpr = Math.ceil(window.devicePixelRatio || 1);

  let isRendering = false;
  const renderAllPages = async () => {
    if (isRendering) return;

    const style = getComputedStyle(wrap);
    const availableWidth =
      wrap.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight);
    if (availableWidth <= 0) return;

    isRendering = true;
    try {
      let cssTotalHeight = 0;
      const pages = [];

      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
          const page = await pdf.getPage(pageNumber);
          const baseViewport = page.getViewport({ scale: 1 });
          const cssScale = availableWidth / baseViewport.width;
          const cssViewport = page.getViewport({ scale: cssScale });
          const hiViewport = page.getViewport({ scale: cssScale * dpr });

          pages.push({ page, cssViewport, hiViewport });
          cssTotalHeight += cssViewport.height;
      }

      canvas.width = Math.round(availableWidth * dpr);
      canvas.height = Math.round(cssTotalHeight * dpr);
      canvas.style.width = `${availableWidth}px`;
      canvas.style.height = `${cssTotalHeight}px`;
      canvas.style.margin = '0';

      linkLayer.style.width = `${availableWidth}px`;
      linkLayer.style.height = `${cssTotalHeight}px`;
      linkLayer.innerHTML = '';

      void canvas.offsetHeight;
      const canvasRect = canvas.getBoundingClientRect();
      const overlayRect = linkLayer.getBoundingClientRect();
      const dx = canvasRect.left - overlayRect.left;
      const dy = canvasRect.top - overlayRect.top;

      let cssYOffset = 0;
      let devYOffset = 0;

      for (const { page, cssViewport, hiViewport } of pages) {
        await page.render({
            canvasContext: context,
            viewport: hiViewport,
            transform: [1, 0, 0, 1, 0, devYOffset]
        }).promise;

        const annotations = await page.getAnnotations();
        for (const annot of annotations) {
          if (annot.subtype !== 'Link') continue;

          const target = annot.url || annot.unsafeUrl;
          if (!target) continue;

          const [x0, y0, x1, y1] =
              cssViewport.convertToViewportRectangle(annot.rect);
          const left = Math.min(x0, x1) + dx;
          const top = Math.min(y0, y1) + cssYOffset + dy;
          const width = Math.abs(x1 - x0);
          const height = Math.abs(y1 - y0);

          const a = document.createElement('a');
          a.href = target;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.style.left = `${left}px`;
          a.style.top = `${top}px`;
          a.style.width = `${width}px`;
          a.style.height = `${height}px`;
          linkLayer.appendChild(a);
        }

        cssYOffset += cssViewport.height;
        devYOffset += hiViewport.height;
      }
    } catch (e) {
      console.error('render error:', e);
    } finally {
      isRendering = false;
    }
  };

  renderAllPages();

  let resizeTimer;
  window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(renderAllPages, 200);
  });
})
.catch(err => console.error('PDF load failed:', err));
