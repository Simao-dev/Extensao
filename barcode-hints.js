const BARCODE_USAGE_DESCRIPTIONS = {
  AUTO: 'Tenta identificar automaticamente qualquer formato. Ideal quando você não sabe qual é o código.',
  EAN13: 'Mais usado em produtos de supermercado, farmácias e varejo em geral (13 dígitos).',
  EAN8: 'Versão compacta usada em embalagens pequenas, como doces, cosméticos e canetas (8 dígitos).',
  UPC: 'Padrão comum em produtos importados, principalmente dos Estados Unidos e Canadá (12 dígitos).',
  ITF14: 'Usado em caixas fechadas, fardos e embalagens de transporte e atacado (14 dígitos).',
  CODE128: 'Muito comum em etiquetas de envio, logística, encomendas, crachás e códigos com letras e números.',
  'GS1-128': 'Usado em logística e indústria para incluir lote, validade e rastreamento.',
  ITF: 'Usado principalmente em boletos bancários, contas de consumo e guias de pagamento.',
  CODE39: 'Comum em crachás, inventário, peças automotivas, bibliotecas e documentos internos.',
  codabar: 'Usado em bancos de sangue, laboratórios, bibliotecas e etiquetas médicas.'
};

function enhanceBarcodeSelect(selectElement) {
  if (!selectElement || selectElement.dataset.enhanced === 'true') return;
  selectElement.dataset.enhanced = 'true';

  const wrapper = document.createElement('div');
  wrapper.className = 'barcode-select-wrapper';

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'barcode-select-trigger';
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', 'false');

  const triggerLabel = document.createElement('span');
  triggerLabel.className = 'barcode-select-label';

  const triggerIcon = document.createElement('i');
  triggerIcon.className = 'fas fa-chevron-down barcode-select-arrow';

  trigger.appendChild(triggerLabel);
  trigger.appendChild(triggerIcon);

  const menu = document.createElement('div');
  menu.className = 'barcode-select-menu';
  menu.setAttribute('role', 'listbox');

  const optionButtons = [];

  function getUsageText(value) {
    return BARCODE_USAGE_DESCRIPTIONS[value] || '';
  }

  function updateSelectedDisplay() {
    const selectedOpt =
      Array.from(selectElement.options).find((opt) => opt.value === selectElement.value) ||
      selectElement.options[0];

    if (selectedOpt) {
      triggerLabel.textContent = selectedOpt.textContent;
      const usage = getUsageText(selectedOpt.value);
      if (usage) {
        trigger.title = usage;
      } else {
        trigger.removeAttribute('title');
      }
    }

    optionButtons.forEach((btn) => {
      const isSelected = btn.dataset.value === selectElement.value;
      btn.classList.toggle('is-selected', isSelected);
      btn.setAttribute('aria-selected', isSelected ? 'true' : 'false');
    });
  }

  function closeMenu() {
    wrapper.classList.remove('is-open');
    trigger.setAttribute('aria-expanded', 'false');
  }

  function openMenu() {
    document.querySelectorAll('.barcode-select-wrapper.is-open').forEach((other) => {
      if (other !== wrapper) {
        other.classList.remove('is-open');
        const otherTrigger = other.querySelector('.barcode-select-trigger');
        if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
      }
    });
    wrapper.classList.add('is-open');
    trigger.setAttribute('aria-expanded', 'true');
  }

  Array.from(selectElement.options).forEach((opt) => {
    const usage = getUsageText(opt.value);
    if (usage) {
      opt.title = usage;
    }

    const optBtn = document.createElement('button');
    optBtn.type = 'button';
    optBtn.className = 'barcode-select-option';
    optBtn.dataset.value = opt.value;
    optBtn.setAttribute('role', 'option');
    if (usage) {
      optBtn.title = usage;
    }

    const optLabel = document.createElement('span');
    optLabel.textContent = opt.textContent;

    const infoIcon = document.createElement('i');
    infoIcon.className = 'fas fa-circle-info barcode-option-info';
    infoIcon.setAttribute('aria-hidden', 'true');

    optBtn.appendChild(optLabel);
    optBtn.appendChild(infoIcon);

    optBtn.addEventListener('click', () => {
      selectElement.value = opt.value;
      closeMenu();
      updateSelectedDisplay();
      selectElement.dispatchEvent(new Event('change', { bubbles: true }));
    });

    menu.appendChild(optBtn);
    optionButtons.push(optBtn);
  });

  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    if (wrapper.classList.contains('is-open')) {
      closeMenu();
    } else {
      openMenu();
    }
  });

  wrapper.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeMenu();
      trigger.focus();
    }
  });

  selectElement.addEventListener('change', updateSelectedDisplay);
  selectElement.addEventListener('sync-ui', updateSelectedDisplay);

  selectElement.classList.add('barcode-select-native-hidden');
  selectElement.parentNode.insertBefore(wrapper, selectElement.nextSibling);
  wrapper.appendChild(trigger);
  wrapper.appendChild(menu);

  updateSelectedDisplay();
}

document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('select.barcode-type').forEach((selectEl) => {
    enhanceBarcodeSelect(selectEl);
  });

  document.addEventListener('click', (e) => {
    document.querySelectorAll('.barcode-select-wrapper.is-open').forEach((openWrapper) => {
      if (!openWrapper.contains(e.target)) {
        openWrapper.classList.remove('is-open');
        const trigger = openWrapper.querySelector('.barcode-select-trigger');
        if (trigger) trigger.setAttribute('aria-expanded', 'false');
      }
    });
  });
});
