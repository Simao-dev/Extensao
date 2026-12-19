(() => {
  if (document.getElementById('ss-print-overlay')) return;

  function barcodeResultListener(request) {
    if (request.type === 'BARCODE_RESULT' && request.data) {
      cleanup();

      chrome.storage.local.get(['theme'], (result) => {
        const isDark = result.theme === 'dark';
        showCustomModal(request.data, isDark);
      });

      chrome.runtime.onMessage.removeListener(barcodeResultListener);
    }
  }

  chrome.runtime.onMessage.addListener(barcodeResultListener);

  function showCustomModal(data, isDarkMode) {
    const modalId = 'barcode-result-modal';
    const existingModal = document.getElementById(modalId);
    if (existingModal) existingModal.remove();

    const bgColor = isDarkMode ? '#374151' : '#ffffff';
    const textColor = isDarkMode ? '#f9fafb' : '#333333';
    const borderColor = isDarkMode ? '#4b5563' : '#ddd';
    const titleColor = isDarkMode ? '#e5e7eb' : '#0284c7';
    const inputBg = isDarkMode ? '#4b5563' : '#f9f9f9';
    const badgeBg = isDarkMode ? '#1f2937' : '#e0f2fe';
    const badgeColor = isDarkMode ? '#38bdf8' : '#0369a1';

    const modal = document.createElement('div');
    modal.id = modalId;
    modal.style.cssText = `
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      background: ${bgColor};
      color: ${textColor};
      padding: 20px;
      border-radius: 12px;
      box-shadow: 0 10px 25px rgba(0,0,0,0.5);
      z-index: 100000000;
      width: 350px;
      font-family: sans-serif;
      text-align: center;
      border: 1px solid ${borderColor};
    `;

    const title = document.createElement('h3');
    title.textContent = 'Resultado do Código de Barras';
    title.style.cssText = `margin: 0 0 10px; color: ${titleColor};`;
    modal.appendChild(title);

    if (data.format) {
      const badge = document.createElement('div');
      badge.textContent = `Tipo: ${data.format}`;
      badge.style.cssText = `
        display: inline-block;
        margin-bottom: 12px;
        padding: 4px 10px;
        border-radius: 999px;
        font-size: 12px;
        font-weight: 600;
        background: ${badgeBg};
        color: ${badgeColor};
      `;
      modal.appendChild(badge);
    }

    const textarea = document.createElement('textarea');
    textarea.readOnly = true;
    textarea.value = data.result || '';
    textarea.style.cssText = `
      width: 95%;
      height: 50px;
      margin-bottom: 15px;
      padding: 10px;
      border: 1px solid ${borderColor};
      border-radius: 6px;
      resize: none;
      font-family: monospace;
      background: ${inputBg};
      color: ${textColor};
      box-sizing: border-box;
    `;
    modal.appendChild(textarea);

    const actions = document.createElement('div');
    actions.style.cssText = 'display: flex; gap: 10px; justify-content: center;';

    const copyBtn = document.createElement('button');
    copyBtn.id = 'copy-barcode-btn';
    copyBtn.textContent = 'Copiar';
    copyBtn.style.cssText = 'padding: 8px 15px; cursor: pointer; background: #0284c7; color: white; border: none; border-radius: 4px;';
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(textarea.value);
      copyBtn.innerText = 'Copiado!';
    };

    const closeBtn = document.createElement('button');
    closeBtn.id = 'close-barcode-btn';
    closeBtn.textContent = 'Fechar';
    closeBtn.style.cssText = 'padding: 8px 15px; cursor: pointer; background: #6c757d; color: white; border: none; border-radius: 4px;';
    closeBtn.onclick = () => modal.remove();

    actions.appendChild(copyBtn);
    actions.appendChild(closeBtn);
    modal.appendChild(actions);

    document.body.appendChild(modal);
  }

  const overlay = document.createElement('div');
  overlay.id = 'ss-print-overlay';
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    background-color: rgba(0, 0, 0, 0.4);
    cursor: crosshair;
    z-index: 99999998;
  `;
  document.body.appendChild(overlay);

  const selectionBox = document.createElement('div');
  selectionBox.id = 'ss-print-selection';
  selectionBox.style.cssText = `
    position: fixed;
    border: 2px dashed #fff;
    background-color: rgba(255, 255, 255, 0.1);
    visibility: hidden;
    z-index: 99999999;
  `;
  document.body.appendChild(selectionBox);

  let isDrawing = false;
  let startX = 0;
  let startY = 0;

  function cleanup() {
    const activeOverlay = document.getElementById('ss-print-overlay');
    const activeSelection = document.getElementById('ss-print-selection');
    if (activeOverlay) activeOverlay.remove();
    if (activeSelection) activeSelection.remove();
    document.removeEventListener('mousemove', onMouseMove);
    document.removeEventListener('mouseup', onMouseUp);
    document.removeEventListener('keydown', onKeyDown);
  }

  const onKeyDown = (e) => {
    if (e.key === 'Escape') {
      chrome.runtime.onMessage.removeListener(barcodeResultListener);
      cleanup();
    }
  };

  const onMouseDown = (e) => {
    if (e.target !== overlay && e.target !== document.body) return;
    isDrawing = true;
    startX = e.clientX;
    startY = e.clientY;
    selectionBox.style.left = `${startX}px`;
    selectionBox.style.top = `${startY}px`;
    selectionBox.style.width = '0px';
    selectionBox.style.height = '0px';
    selectionBox.style.visibility = 'visible';
    e.preventDefault();
    e.stopPropagation();
  };

  const onMouseMove = (e) => {
    if (!isDrawing) return;
    const left = Math.min(startX, e.clientX);
    const top = Math.min(startY, e.clientY);
    const width = Math.abs(e.clientX - startX);
    const height = Math.abs(e.clientY - startY);
    selectionBox.style.left = `${left}px`;
    selectionBox.style.top = `${top}px`;
    selectionBox.style.width = `${width}px`;
    selectionBox.style.height = `${height}px`;
  };

  const onMouseUp = (e) => {
    if (!isDrawing) return;
    isDrawing = false;
    const x = Math.min(startX, e.clientX);
    const y = Math.min(startY, e.clientY);
    const w = Math.abs(e.clientX - startX);
    const h = Math.abs(e.clientY - startY);
    const dpr = window.devicePixelRatio || 1;

    if (w > 5 && h > 5) {
      // Oculta o overlay antes da captura para preservar o contraste real do código de barras
      overlay.style.display = 'none';
      selectionBox.style.display = 'none';

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          chrome.storage.local.get(['readBarcodeType'], (stored) => {
            chrome.runtime.sendMessage({
              type: 'BARCODE_AREA_SELECTED',
              data: {
                x,
                y,
                w,
                h,
                dpr,
                vw: window.innerWidth,
                vh: window.innerHeight,
                barcodeType: (stored && stored.readBarcodeType) || 'AUTO'
              }
            });
          });
        });
      });
    } else {
      chrome.runtime.onMessage.removeListener(barcodeResultListener);
      cleanup();
    }
  };

  overlay.addEventListener('mousedown', onMouseDown);
  document.addEventListener('mousemove', onMouseMove);
  document.addEventListener('mouseup', onMouseUp);
  document.addEventListener('keydown', onKeyDown);
})();
