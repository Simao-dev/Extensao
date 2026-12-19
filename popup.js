document.addEventListener('DOMContentLoaded', function () {

    // Elementos DOM 
    const showQrGeneratorButton = document.getElementById('btn-show-qr-generator');
    const showBarcodeGeneratorButton = document.getElementById('btn-show-barcode-generator');
    const printSelectionButton = document.getElementById('btn-print-selection');
    const readQrButton = document.getElementById('btn-read-qrcode');
    const readBarcodeButton = document.getElementById('btn-read-barcode');
    const startReadBarcodeButton = document.getElementById('btn-start-read-barcode');
    const readBarcodeTypeSelect = document.getElementById('read-barcode-type');

    const qrGeneratorSection = document.getElementById('qr-generator-section');
    const barcodeGeneratorSection = document.getElementById('barcode-generator-section');
    const barcodeReaderSection = document.getElementById('barcode-reader-section');

    // Função auxiliar para alternar a visibilidade de uma seção
    function toggleSection(sectionElement, ...otherSections) {
        if (sectionElement.style.display === 'none' || sectionElement.style.display === '') {
            sectionElement.style.display = 'block';
            otherSections.forEach((other) => {
                if (other) other.style.display = 'none';
            });
        } else {
            sectionElement.style.display = 'none';
        }
    }

    // Restaura e salva o último tipo selecionado para leitura de código de barras
    if (readBarcodeTypeSelect && typeof chrome.storage !== 'undefined' && chrome.storage.local) {
        chrome.storage.local.get(['readBarcodeType'], (result) => {
            if (result && result.readBarcodeType) {
                readBarcodeTypeSelect.value = result.readBarcodeType;
                readBarcodeTypeSelect.dispatchEvent(new Event('sync-ui'));
            }
        });

        readBarcodeTypeSelect.addEventListener('change', () => {
            chrome.storage.local.set({ readBarcodeType: readBarcodeTypeSelect.value });
        });
    }

    // Função de comunicação geral (usada para Imprimir Seleção, Ler QR Code e Ler Código de Barras)
    async function handleExtensionAction(action, extraData = {}) {
        if (typeof chrome.runtime === 'undefined' || !chrome.runtime.sendMessage) {
            console.error("Erro: chrome.runtime.sendMessage não está disponível.");
            return;
        }

        chrome.runtime.sendMessage({ action: action, ...extraData }, function (response) {
            if (chrome.runtime.lastError) {
                console.warn(`Erro ao enviar mensagem para background (${action}):`, chrome.runtime.lastError.message);
            }
        });

        // Fecha o popup após iniciar a ação de seleção de tela
        window.close();
    }

    // Lógica do Gerador de QR Code (Alternar Visibilidade)
    if (showQrGeneratorButton && qrGeneratorSection) {
        showQrGeneratorButton.addEventListener('click', function () {
            toggleSection(qrGeneratorSection, barcodeGeneratorSection, barcodeReaderSection);
        });
    }

    // Lógica do Gerador de Código de Barras (Alternar Visibilidade)
    if (showBarcodeGeneratorButton && barcodeGeneratorSection) {
        showBarcodeGeneratorButton.addEventListener('click', function () {
            toggleSection(barcodeGeneratorSection, qrGeneratorSection, barcodeReaderSection);
        });
    }

    // Lógica para o botão "Imprimir Seleção (Print)" 
    if (printSelectionButton) {
        printSelectionButton.addEventListener('click', () => {
            handleExtensionAction("START_PRINT_SELECTION");
        });
    }

    // Lógica para o botão "Ler QR Code da Tela"
    if (readQrButton) {
        readQrButton.addEventListener('click', () => {
            handleExtensionAction("START_QR_READING");
        });
    }

    // Lógica para o botão "Ler Código de Barras da Tela" (Alternar seletor de tipo)
    if (readBarcodeButton && barcodeReaderSection) {
        readBarcodeButton.addEventListener('click', () => {
            toggleSection(barcodeReaderSection, qrGeneratorSection, barcodeGeneratorSection);
        });
    }

    // Inicia a seleção na tela com o tipo escolhido
    if (startReadBarcodeButton) {
        startReadBarcodeButton.addEventListener('click', () => {
            const barcodeType = readBarcodeTypeSelect ? readBarcodeTypeSelect.value : 'AUTO';
            if (typeof chrome.storage !== 'undefined' && chrome.storage.local) {
                chrome.storage.local.set({ readBarcodeType: barcodeType }, () => {
                    handleExtensionAction("START_BARCODE_READING", { barcodeType });
                });
            } else {
                handleExtensionAction("START_BARCODE_READING", { barcodeType });
            }
        });
    }

});
