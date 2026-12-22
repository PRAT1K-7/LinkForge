const STORAGE_KEY = 'linkforge_history_v1';

const form = document.getElementById('link-form');
const originalUrlInput = document.getElementById('original-url');
const clearUrlBtn = document.getElementById('clear-url-btn');
const urlError = document.getElementById('url-error');
const domainSelect = document.getElementById('domain-select');
const customDomainInput = document.getElementById('custom-domain-input');
const customAliasInput = document.getElementById('custom-alias');
const randomAliasBtn = document.getElementById('random-alias-btn');
const livePreviewUrl = document.getElementById('live-preview-url');

const resultCard = document.getElementById('result-card');
const resultOriginal = document.getElementById('result-original');
const resultLink = document.getElementById('result-link');
const copyBtn = document.getElementById('copy-btn');

const historySection = document.getElementById('history-section');
const historyList = document.getElementById('history-list');
const clearHistoryBtn = document.getElementById('clear-history-btn');

function generateRandomAlias(length = 6) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function sanitizeAlias(value) {
  return value.trim().replace(/[^a-zA-Z0-9-_.]/g, '-').replace(/-+/g, '-');
}

function getActiveDomain() {
  if (domainSelect.value === 'custom') {
    const custom = customDomainInput.value.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
    return custom || window.location.host || 'yourdomain.com';
  }
  return window.location.host || domainSelect.value;
}

function updateLivePreview() {
  const origin = window.location.origin !== 'null' ? window.location.origin : `https://${getActiveDomain()}`;
  const rawAlias = customAliasInput.value.trim();
  const alias = rawAlias ? sanitizeAlias(rawAlias) : 'my-custom-link';

  livePreviewUrl.innerHTML = `<span class="preview-domain">${origin}</span>/<span class="preview-alias">${alias}</span>`;
}

function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveHistory(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function renderHistory() {
  const items = loadHistory();
  historyList.innerHTML = '';

  if (items.length === 0) {
    historySection.hidden = true;
    return;
  }

  historySection.hidden = false;

  items.forEach((item, index) => {
    const li = document.createElement('li');
    li.className = 'history-item';

    li.innerHTML = `
      <div class="history-links">
        <a href="${item.original}" target="_blank" rel="noopener noreferrer" class="history-short">${item.short}</a>
        <span class="history-orig">${item.original}</span>
      </div>
      <div class="history-actions">
        <button type="button" class="copy-btn" data-copy="${item.short}">Copy</button>
        <button type="button" class="icon-btn" data-delete="${index}" title="Delete">✕</button>
      </div>
    `;

    historyList.appendChild(li);
  });
}

async function copyText(text, buttonEl) {
  try {
    await navigator.clipboard.writeText(text);
    const originalText = buttonEl.textContent;
    buttonEl.textContent = 'Copied!';
    buttonEl.classList.add('copied');
    setTimeout(() => {
      buttonEl.textContent = originalText;
      buttonEl.classList.remove('copied');
    }, 1500);
  } catch {
    buttonEl.textContent = 'Failed';
  }
}

originalUrlInput.addEventListener('input', () => {
  clearUrlBtn.hidden = originalUrlInput.value.length === 0;
  urlError.textContent = '';
});

clearUrlBtn.addEventListener('click', () => {
  originalUrlInput.value = '';
  clearUrlBtn.hidden = true;
  urlError.textContent = '';
  originalUrlInput.focus();
});

domainSelect.addEventListener('change', () => {
  customDomainInput.hidden = domainSelect.value !== 'custom';
  if (!customDomainInput.hidden) {
    customDomainInput.focus();
  }
  updateLivePreview();
});

customDomainInput.addEventListener('input', updateLivePreview);
customAliasInput.addEventListener('input', updateLivePreview);

randomAliasBtn.addEventListener('click', () => {
  customAliasInput.value = generateRandomAlias();
  updateLivePreview();
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const original = originalUrlInput.value.trim();

  if (!isValidUrl(original)) {
    urlError.textContent = 'Please enter a valid URL starting with http:// or https://';
    originalUrlInput.focus();
    return;
  }

  const rawAlias = customAliasInput.value.trim();
  const alias = rawAlias ? sanitizeAlias(rawAlias) : generateRandomAlias();

  try {
    const res = await fetch('/api/links', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ original, alias })
    });
    const data = await res.json();
    if (!res.ok) {
      urlError.textContent = data.error || 'Failed to create link.';
      return;
    }

    resultOriginal.textContent = data.original;
    resultLink.textContent = data.short;
    resultLink.href = data.short;
    resultCard.hidden = false;

    const history = loadHistory();
    history.unshift({ short: data.short, original: data.original, createdAt: Date.now() });
    saveHistory(history.slice(0, 20));
    renderHistory();
  } catch {
    urlError.textContent = 'Server not reachable. Make sure the backend is running.';
  }
});

copyBtn.addEventListener('click', () => {
  copyText(resultLink.textContent, copyBtn);
});

historyList.addEventListener('click', (e) => {
  const copyTarget = e.target.closest('[data-copy]');
  if (copyTarget) {
    copyText(copyTarget.getAttribute('data-copy'), copyTarget);
    return;
  }

  const deleteTarget = e.target.closest('[data-delete]');
  if (deleteTarget) {
    const idx = Number(deleteTarget.getAttribute('data-delete'));
    const history = loadHistory();
    history.splice(idx, 1);
    saveHistory(history);
    renderHistory();
  }
});

clearHistoryBtn.addEventListener('click', () => {
  localStorage.removeItem(STORAGE_KEY);
  renderHistory();
});

updateLivePreview();
renderHistory();
