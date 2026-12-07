document.addEventListener('DOMContentLoaded', function () {
    const BARCODE_FORMATS = {
        EAN13: {
            format: 'EAN13',
            placeholder: 'Ex: 7891234567895 (12 ou 13 dígitos)',
            error: 'Dados inválidos para EAN-13 (GTIN-13). Informe 12 ou 13 dígitos numéricos válidos.'
        },
        EAN8: {
            format: 'EAN8',
            placeholder: 'Ex: 12345670 (7 ou 8 dígitos)',
            error: 'Dados inválidos para EAN-8. Informe 7 ou 8 dígitos numéricos válidos.'
        },
        UPC: {
            format: 'UPC',
            placeholder: 'Ex: 012345678905 (11 ou 12 dígitos)',
            error: 'Dados inválidos para UPC. Informe 11 ou 12 dígitos numéricos válidos.'
        },
        ITF14: {
            format: 'ITF14',
            placeholder: 'Ex: 12345678901231 (13 ou 14 dígitos)',
            error: 'Dados inválidos para ITF-14 (DUN-14). Informe 13 ou 14 dígitos numéricos válidos.'
        },
        CODE128: {
            format: 'CODE128',
            placeholder: 'Texto ou números (ASCII)',
            error: 'Dados inválidos para Code 128. Utilize caracteres ASCII válidos.'
        },
        'GS1-128': {
            format: 'CODE128',
            ean128: true,
            placeholder: 'Ex: (01)07891234567895',
            error: 'Dados inválidos para GS1-128. Informe dados válidos (ex.: (01)07891234567895).'
        },
        ITF: {
            format: 'ITF',
            placeholder: 'Quantidade par de dígitos (ex: 123456)',
            error: 'Dados inválidos para Intercalado 2 de 5. Informe uma quantidade par de dígitos numéricos.'
        },
        CODE39: {
            format: 'CODE39',
            placeholder: 'Ex: ABC-1234',
            error: 'Dados inválidos para Code 39. Utilize letras, números ou - . $ / + % espaço.'
        },
        codabar: {
            format: 'codabar',
            placeholder: 'Ex: A123456B',
            error: 'Dados inválidos para Codabar. Utilize dígitos (0-9) e - $ : / . + (com A-D opcionais no início/fim).'
        }
    };

    const dataInput = document.querySelector('.barcode-data');
    const sizeInput = document.querySelector('.barcode-size');
    const typeSelect = document.getElementById('barcode-type');
    const generateButton = document.querySelector('.generate-barcode');
    const barcodeContainer = document.getElementById('barcode-container');
    const printButton = document.getElementById('btn-print-barcode');

    function showError(message) {
        if (!barcodeContainer) return;
        barcodeContainer.innerHTML = '';
        const msg = document.createElement('p');
        msg.className = 'barcode-error';
        msg.textContent = message;
        barcodeContainer.appendChild(msg);
    }

    if (typeSelect && dataInput) {
        typeSelect.addEventListener('change', function () {
            const config = BARCODE_FORMATS[typeSelect.value];
            if (config) {
                dataInput.placeholder = config.placeholder;
            }
        });
    }

    if (generateButton) {
        generateButton.addEventListener('click', function () {
            const rawData = dataInput ? dataInput.value.trim() : '';
            const size = sizeInput ? parseInt(sizeInput.value, 10) : NaN;
            const selectedType = typeSelect ? typeSelect.value : 'CODE128';
            const config = BARCODE_FORMATS[selectedType];

            if (barcodeContainer) barcodeContainer.innerHTML = '';
            if (printButton) printButton.style.display = 'none';

            if (!rawData || isNaN(size) || size < 20 || size > 300) {
                showError('Preencha os dados e um tamanho válido entre 20 e 300px.');
                return;
            }

            if (!config || typeof JsBarcode === 'undefined') {
                showError('Biblioteca de código de barras indisponível.');
                return;
            }

            const encodedValue = config.ean128 ? rawData.replace(/[()]/g, '') : rawData;
            if (!encodedValue) {
                showError(config.error);
                return;
            }

            const canvas = document.createElement('canvas');
            let isValid = false;

            const options = {
                format: config.format,
                width: 2,
                height: size,
                displayValue: true,
                background: '#ffffff',
                lineColor: '#000000',
                margin: 10,
                valid: function (status) {
                    isValid = status;
                }
            };

            if (config.ean128) {
                options.ean128 = true;
                options.text = rawData;
            }

            try {
                JsBarcode(canvas, encodedValue, options);
            } catch (e) {
                isValid = false;
            }

            if (!isValid) {
                showError(config.error);
                return;
            }

            if (barcodeContainer) {
                barcodeContainer.appendChild(canvas);
            }
            if (printButton) {
                printButton.style.display = 'block';
            }
        });
    }

    if (printButton) {
        printButton.addEventListener('click', function () {
            const canvas = barcodeContainer ? barcodeContainer.querySelector('canvas') : null;
            if (!canvas || typeof canvas.toDataURL !== 'function') {
                console.warn('Nenhum código de barras gerado para imprimir.');
                return;
            }

            const dataUrl = canvas.toDataURL('image/png');
            const printWindow = window.open('', '_blank');
            if (!printWindow) return;

            printWindow.document.write('<html><head><title>Imprimir Código de Barras</title></head><body>');
            printWindow.document.write('<style>');
            printWindow.document.write('body { display: block; margin: 0; padding: 0; }');
            printWindow.document.write('img { display: block; margin: 0 auto; padding-top: 5mm; max-width: 100%; height: auto; }');
            printWindow.document.write('</style>');
            printWindow.document.write(`<img src="${dataUrl}" alt="Código de Barras para impressão">`);
            printWindow.document.write('</body></html>');
            printWindow.document.close();

            printWindow.onload = function () {
                printWindow.print();
            };
        });
    }
});

