// IMPORTAÇÃO DAS BIBLIOTECAS jsQR E ZXing
try {
    importScripts('lib/jsQR.js'); 
} catch (e) {
    console.error("Erro ao carregar jsQR.js no Service Worker:", e);
}

try {
    importScripts('lib/zxing.min.js');
} catch (e) {
    console.error("Erro ao carregar zxing.min.js no Service Worker:", e);
}

const BARCODE_FORMAT_LABELS = {
    EAN_13: 'EAN-13',
    EAN_8: 'EAN-8',
    UPC_A: 'UPC-A',
    UPC_E: 'UPC-E',
    ITF: 'ITF / Intercalado 2 de 5',
    CODE_128: 'Code 128',
    CODE_39: 'Code 39',
    CODABAR: 'Codabar',
    UPC_EAN_EXTENSION: 'Extensão UPC/EAN'
};

const READ_TYPE_LABELS = {
    AUTO: 'Automático',
    EAN13: 'EAN-13',
    EAN8: 'EAN-8',
    UPC: 'UPC',
    ITF14: 'ITF-14',
    CODE128: 'Code 128',
    'GS1-128': 'GS1-128',
    ITF: 'Intercalado 2 de 5',
    CODE39: 'Code 39',
    codabar: 'Codabar'
};

function buildBarcodeHints(Z, barcodeType) {
    const hints = new Map();
    hints.set(Z.DecodeHintType.TRY_HARDER, true);

    const formatMap = {
        EAN13: [Z.BarcodeFormat.EAN_13],
        EAN8: [Z.BarcodeFormat.EAN_8],
        UPC: [Z.BarcodeFormat.UPC_A, Z.BarcodeFormat.UPC_E],
        ITF14: [Z.BarcodeFormat.ITF],
        ITF: [Z.BarcodeFormat.ITF],
        CODE128: [Z.BarcodeFormat.CODE_128],
        'GS1-128': [Z.BarcodeFormat.CODE_128],
        CODE39: [Z.BarcodeFormat.CODE_39],
        codabar: [Z.BarcodeFormat.CODABAR]
    };

    const selectedFormats = formatMap[barcodeType] || [
        Z.BarcodeFormat.EAN_13,
        Z.BarcodeFormat.EAN_8,
        Z.BarcodeFormat.UPC_A,
        Z.BarcodeFormat.UPC_E,
        Z.BarcodeFormat.ITF,
        Z.BarcodeFormat.CODE_128,
        Z.BarcodeFormat.CODE_39,
        Z.BarcodeFormat.CODABAR,
        Z.BarcodeFormat.UPC_EAN_EXTENSION
    ];

    hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, selectedFormats);

    if (barcodeType === 'ITF14') {
        hints.set(Z.DecodeHintType.ALLOWED_LENGTHS, [14]);
    } else if (barcodeType === 'ITF') {
        const itfLengths = [];
        for (let len = 6; len <= 48; len += 2) itfLengths.push(len);
        hints.set(Z.DecodeHintType.ALLOWED_LENGTHS, itfLengths);
    }

    return hints;
}

// FUNÇÃO DE DECODIFICAÇÃO DE QR CODE
function decodeQRCode(imageData) {
    if (!self.jsQR) { 
        return "Erro: jsQR não está definido.";
    }

    const code = self.jsQR(
        imageData.data,
        imageData.width,
        imageData.height
    );

    return code ? code.data : null; 
}

function rotateLuminances90(luminances, width, height) {
    const rotated = new Uint8ClampedArray(width * height);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            rotated[x * height + (height - 1 - y)] = luminances[y * width + x];
        }
    }
    return rotated;
}

function padLuminances(luminances, width, height, pad) {
    const dstW = width + pad * 2;
    const dstH = height + pad * 2;
    const padded = new Uint8ClampedArray(dstW * dstH);
    padded.fill(255);
    for (let y = 0; y < height; y++) {
        const srcOff = y * width;
        const dstOff = (y + pad) * dstW + pad;
        padded.set(luminances.subarray(srcOff, srcOff + width), dstOff);
    }
    return { luminances: padded, width: dstW, height: dstH };
}

function buildUpscaledBinarizedBand(luminances, srcW, srcH, scaleX, pad, threshold) {
    const y0 = Math.max(0, Math.floor(srcH * 0.05));
    const y1 = Math.min(srcH, Math.ceil(srcH * 0.95));
    const bandH = Math.max(1, y1 - y0);
    const step = Math.max(1, Math.floor(bandH / 48));
    const rows = [];
    for (let y = y0; y < y1; y += step) {
        rows.push(y);
    }

    const innerW = Math.max(1, Math.round(srcW * scaleX));
    const dstW = innerW + pad * 2;
    const dstH = rows.length + pad * 2;
    const out = new Uint8ClampedArray(dstW * dstH);
    out.fill(255);
    const sx = srcW / innerW;

    for (let r = 0; r < rows.length; r++) {
        const srcOff = rows[r] * srcW;
        const dstOff = (r + pad) * dstW + pad;
        for (let x = 0; x < innerW; x++) {
            const gx = (x + 0.5) * sx - 0.5;
            const x0 = Math.max(0, Math.floor(gx));
            const x1 = Math.min(srcW - 1, x0 + 1);
            const wx = Math.max(0, gx - x0);
            const v = luminances[srcOff + x0] * (1 - wx) + luminances[srcOff + x1] * wx;
            out[dstOff + x] = v < threshold ? 0 : 255;
        }
    }

    return { luminances: out, width: dstW, height: dstH };
}

function tryDecodeWithSource(Z, source, hints, binarizers) {
    const reader = new Z.MultiFormatReader();
    reader.setHints(hints);

    const sources = [source, new Z.InvertedLuminanceSource(source)];
    for (const src of sources) {
        for (const Binarizer of binarizers) {
            try {
                const bitmap = new Z.BinaryBitmap(new Binarizer(src));
                return reader.decodeWithState(bitmap);
            } catch (e) {
                // Tenta próximo binarizador / polaridade
            }
        }
    }
    return null;
}

function decodeLuminanceOrientation(Z, luminances, width, height, hints) {
    const pad = 24;
    const padded = padLuminances(luminances, width, height, pad);
    const baseSource = new Z.RGBLuminanceSource(padded.luminances, padded.width, padded.height);
    let result = tryDecodeWithSource(Z, baseSource, hints, [Z.HybridBinarizer, Z.GlobalHistogramBinarizer]);
    if (result) return result;

    let minL = 255;
    let maxL = 0;
    for (let i = 0; i < luminances.length; i++) {
        const v = luminances[i];
        if (v < minL) minL = v;
        if (v > maxL) maxL = v;
    }
    const midThreshold = Math.round((minL + maxL) / 2);
    const thresholds = Array.from(new Set([128, midThreshold, 105, 150]));

    // Upscaling horizontal + binarização limpa recupera barras finas (ex.: boletos ITF) sob escala/anti-aliasing
    for (const scaleX of [2, 4]) {
        for (const threshold of thresholds) {
            const band = buildUpscaledBinarizedBand(luminances, width, height, scaleX, pad, threshold);
            const bandSource = new Z.RGBLuminanceSource(band.luminances, band.width, band.height);
            result = tryDecodeWithSource(Z, bandSource, hints, [Z.GlobalHistogramBinarizer]);
            if (result) return result;
        }
    }

    return null;
}

// FUNÇÃO DE DECODIFICAÇÃO DE CÓDIGO DE BARRAS
function decodeBarcode(imageData, barcodeType = 'AUTO') {
    if (!self.ZXing) {
        return { error: "Erro: ZXing não está definido." };
    }

    const Z = self.ZXing;
    const { width, height, data } = imageData;
    if (width <= 0 || height <= 0) {
        return null;
    }

    const total = width * height;
    const luminances = new Uint8ClampedArray(total);
    for (let i = 0; i < total; i++) {
        const j = i * 4;
        luminances[i] = (data[j] + 2 * data[j + 1] + data[j + 2]) >> 2;
    }

    const hints = buildBarcodeHints(Z, barcodeType);

    let result = decodeLuminanceOrientation(Z, luminances, width, height, hints);

    if (!result) {
        const rotatedLuminances = rotateLuminances90(luminances, width, height);
        result = decodeLuminanceOrientation(Z, rotatedLuminances, height, width, hints);
    }

    if (!result) {
        return null;
    }

    const formatKey = Z.BarcodeFormat[result.getBarcodeFormat()];
    let formatLabel = BARCODE_FORMAT_LABELS[formatKey] || formatKey || '';
    if (barcodeType === 'GS1-128' || barcodeType === 'ITF14') {
        formatLabel = READ_TYPE_LABELS[barcodeType];
    }

    return {
        text: result.getText(),
        format: formatLabel
    };
}


// FUNÇÃO DE RECORTAR IMAGEM 
async function cropImage(dataUrl, cropX, cropY, cropWidth, cropHeight) {
    const response = await fetch(dataUrl);
    const blob = await response.blob();
    const imageBitmap = await createImageBitmap(blob);

    const canvas = new OffscreenCanvas(cropWidth, cropHeight);
    const ctx = canvas.getContext('2d');

    ctx.drawImage(
        imageBitmap,
        cropX, cropY, cropWidth, cropHeight,
        0, 0, cropWidth, cropHeight
    );

    const croppedBlob = await canvas.convertToBlob({ type: 'image/png' });

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(croppedBlob);
    });
}


// FUNÇÃO DE PROCESSAMENTO DO QR CODE
async function processQRCode(dataUrl, cropX, cropY, cropWidth, cropHeight, tabId) {
    const finalX = Math.round(cropX);
    const finalY = Math.round(cropY);
    const finalW = Math.round(cropWidth);
    const finalH = Math.round(cropHeight);

    const response = await fetch(dataUrl);
    const blob = await response.blob();

    createImageBitmap(blob)
        .then(imageBitmap => {
            const canvas = new OffscreenCanvas(finalW, finalH);
            const ctx = canvas.getContext('2d');

            ctx.drawImage(
                imageBitmap,
                finalX, finalY, finalW, finalH,
                0, 0, finalW, finalH
            );
            
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const qrResult = decodeQRCode(imageData);
            
            chrome.tabs.sendMessage(tabId, {
                type: 'QR_CODE_RESULT',
                data: { result: qrResult || "Nenhum QR Code válido encontrado na área selecionada." }
            }, 
            
            () => { 
                if (chrome.runtime.lastError) {
                    console.warn(`Erro (silenciado) ao enviar QR_CODE_RESULT para a tab ${tabId}:`, chrome.runtime.lastError.message);
                }
            });
        })
        .catch(error => {
            console.error("Erro no processamento do QR Code:", error);
            
            chrome.tabs.sendMessage(tabId, {
                type: 'QR_CODE_RESULT',
                data: { result: `Erro ao processar QR Code: ${error.message}` }
            }, () => { 
                if (chrome.runtime.lastError) {
                    console.warn(`Erro (silenciado) ao enviar QR_CODE_RESULT para a tab ${tabId}:`, chrome.runtime.lastError.message);
                }
            });
        });
}


// FUNÇÃO DE PROCESSAMENTO DO CÓDIGO DE BARRAS
async function processBarcode(dataUrl, selection, tabId) {
    try {
        const response = await fetch(dataUrl);
        const blob = await response.blob();
        const imageBitmap = await createImageBitmap(blob);

        const scaleX = selection.vw > 0 ? imageBitmap.width / selection.vw : (selection.dpr || 1);
        const scaleY = selection.vh > 0 ? imageBitmap.height / selection.vh : (selection.dpr || 1);

        const finalX = Math.max(0, Math.round(selection.x * scaleX));
        const finalY = Math.max(0, Math.round(selection.y * scaleY));
        const finalW = Math.min(imageBitmap.width - finalX, Math.round(selection.w * scaleX));
        const finalH = Math.min(imageBitmap.height - finalY, Math.round(selection.h * scaleY));

        if (finalW <= 0 || finalH <= 0) {
            throw new Error("Área selecionada inválida.");
        }

        const canvas = new OffscreenCanvas(finalW, finalH);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(
            imageBitmap,
            finalX, finalY, finalW, finalH,
            0, 0, finalW, finalH
        );

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const barcodeType = selection.barcodeType || 'AUTO';
        const decoded = decodeBarcode(imageData, barcodeType);

        let payload;
        if (decoded && decoded.error) {
            payload = { success: false, result: decoded.error, format: '' };
        } else if (decoded) {
            payload = { success: true, result: decoded.text, format: decoded.format };
        } else {
            const typeLabel = READ_TYPE_LABELS[barcodeType];
            const notFoundMsg = barcodeType !== 'AUTO' && typeLabel
                ? `Nenhum código de barras (${typeLabel}) válido encontrado na área selecionada.`
                : "Nenhum código de barras válido encontrado na área selecionada.";
            payload = {
                success: false,
                result: notFoundMsg,
                format: ''
            };
        }

        chrome.tabs.sendMessage(tabId, {
            type: 'BARCODE_RESULT',
            data: payload
        }, () => {
            if (chrome.runtime.lastError) {
                console.warn(`Erro (silenciado) ao enviar BARCODE_RESULT para a tab ${tabId}:`, chrome.runtime.lastError.message);
            }
        });
    } catch (error) {
        console.error("Erro no processamento do Código de Barras:", error);
        chrome.tabs.sendMessage(tabId, {
            type: 'BARCODE_RESULT',
            data: { success: false, result: `Erro ao processar Código de Barras: ${error.message}`, format: '' }
        }, () => {
            if (chrome.runtime.lastError) {
                console.warn(`Erro (silenciado) ao enviar BARCODE_RESULT para a tab ${tabId}:`, chrome.runtime.lastError.message);
            }
        });
    }
}

function isRestrictedUrl(url) {
    if (!url) return true;
    return (
        url.startsWith('chrome://') ||
        url.startsWith('edge://') ||
        url.startsWith('chrome-extension://') ||
        url.startsWith('about:')
    );
}

function injectSelectionScript(file) {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        const tab = tabs[0];
        if (tab && !isRestrictedUrl(tab.url)) {
            chrome.scripting.executeScript({
                target: { tabId: tab.id },
                files: [file]
            });
        } else {
            console.warn("Extensão bloqueada em páginas internas do navegador.");
        }
    });
}


// LISTENERS DE MENSAGENS
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {

    // INICIAR SELEÇÃO PARA IMPRESSÃO
    if (request.action === 'START_PRINT_SELECTION') {
        injectSelectionScript('print-selection.js');
        return true;
    }


    // INICIAR SELEÇÃO PARA LEITURA QR CODE
    if (request.action === 'START_QR_READING') {
        injectSelectionScript('qr-selection.js');
        return true;
    }


    // INICIAR SELEÇÃO PARA LEITURA DE CÓDIGO DE BARRAS
    if (request.action === 'START_BARCODE_READING') {
        if (request.barcodeType && chrome.storage && chrome.storage.local) {
            chrome.storage.local.set({ readBarcodeType: request.barcodeType });
        }
        injectSelectionScript('barcode-selection.js');
        return true;
    }


    // RECEBER ÁREA SELECIONADA DO SCRIPT DE IMPRESSÃO
    if (request.type === 'CROP_AREA') { 
        const tabId = sender.tab.id;
        const { x, y, w, h, dpr } = request.data;
        
        chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
            
            // Lógica de IMPRESSÃO
            cropImage(dataUrl, x * dpr, y * dpr, w * dpr, h * dpr)
            .then(croppedDataUrl => {
                chrome.tabs.create({ url: "print.html" }, (newTab) => {
                    const listener = function(tabId, info) {
                        if (tabId === newTab.id && info.status === 'complete') {
                            chrome.tabs.onUpdated.removeListener(listener);

                            chrome.tabs.sendMessage(newTab.id, {
                                type: 'PRINT_IMAGE',
                                image: croppedDataUrl
                            }, 
                            
                            () => { 
                                if (chrome.runtime.lastError) {
                                    console.error('Erro ao enviar PRINT_IMAGE:', chrome.runtime.lastError.message);
                                }
                            });
                        }
                    };
                    chrome.tabs.onUpdated.addListener(listener);
                });
            })
            .catch(error => {
                console.error("Erro ao recortar a imagem para impressão:", error);
            });
        });
        return true;
    }


    // RECEBER ÁREA SELECIONADA DO SCRIPT DE QR CODE 
    if (request.type === 'QR_AREA_SELECTED') {
        const tabId = sender.tab.id;
        const { x, y, w, h, dpr } = request.data;
        
        chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
            
            // Lógica de LEITURA QR CODE
            processQRCode(dataUrl, x * dpr, y * dpr, w * dpr, h * dpr, tabId);
        });
        return true;
    }


    // RECEBER ÁREA SELECIONADA DO SCRIPT DE CÓDIGO DE BARRAS
    if (request.type === 'BARCODE_AREA_SELECTED') {
        const tabId = sender.tab.id;

        chrome.tabs.captureVisibleTab(null, { format: 'png' }, (dataUrl) => {
            if (chrome.runtime.lastError || !dataUrl) {
                const msg = chrome.runtime.lastError ? chrome.runtime.lastError.message : 'Falha ao capturar tela.';
                chrome.tabs.sendMessage(tabId, {
                    type: 'BARCODE_RESULT',
                    data: { success: false, result: `Erro ao capturar tela: ${msg}`, format: '' }
                }, () => {});
                return;
            }
            processBarcode(dataUrl, request.data, tabId);
        });
        return true;
    }


    // IMPRIMIR ETIQUETA 
    if (request.action === 'START_LABEL_PRINT') {
        const { content } = request.data;
        
        chrome.tabs.create({ url: "print.html" }, (newTab) => {
            const listener = function(tabId, info) {
                if (tabId === newTab.id && info.status === 'complete') {
                    chrome.tabs.onUpdated.removeListener(listener);
                    
                    chrome.tabs.sendMessage(newTab.id, {
                        type: 'PRINT_LABEL',
                        content: content
                    }, 
                    //Adiciona callback para evitar "Receiving end does not exist"
                    () => { 
                        if (chrome.runtime.lastError) {
                            console.error('Erro ao enviar PRINT_LABEL:', chrome.runtime.lastError.message);
                        }
                    });
                }
            };
            chrome.tabs.onUpdated.addListener(listener);
        });
        return true;
    }
});

// ABRE PÁGINA DE BOAS-VINDAS (INSTALAÇÃO) OU NOVIDADES (ATUALIZAÇÃO)
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        chrome.tabs.create({
            url: chrome.runtime.getURL('boas-vindas.html')
        });
    } else if (details.reason === 'update') {
        const currentVersion = chrome.runtime.getManifest().version;
        if (details.previousVersion && details.previousVersion !== currentVersion) {
            chrome.tabs.create({
                url: chrome.runtime.getURL('novidades.html')
            });
        }
    }
});