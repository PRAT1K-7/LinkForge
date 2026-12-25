const form = document.querySelector('.shortener');
const urlInput = document.getElementById('destination-url');
const aliasInput = document.getElementById('custom-identifier');
const randomAliasBtn = document.getElementById('random-alias-btn');
const livePreviewUrl = document.getElementById('live-preview-url');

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

function updateLivePreview() {
  if (!livePreviewUrl) return;
  const origin = window.location.origin !== 'null' ? window.location.origin : 'https://weather.3cm.us';
  const raw = aliasInput.value.trim();
  const alias = raw ? sanitizeAlias(raw) : 'my-custom-link';
  livePreviewUrl.innerHTML = `<span class="preview-origin">${origin}</span>/<span class="preview-alias">${alias}</span>`;
}

if (aliasInput) {
  aliasInput.addEventListener('input', updateLivePreview);
}

if (randomAliasBtn) {
  randomAliasBtn.addEventListener('click', () => {
    aliasInput.value = generateRandomAlias();
    updateLivePreview();
  });
}

updateLivePreview();

function getOrCreateResultBox() {
  let box = document.getElementById('shortener-result');
  if (!box) {
    box = document.createElement('div');
    box.id = 'shortener-result';
    box.className = 'shortener-result';
    form.appendChild(box);
  }
  return box;
}

function showError(message) {
  const box = getOrCreateResultBox();
  box.innerHTML = `<p class="result-error">${message}</p>`;
}

function copyText(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const prev = btn.textContent;
    btn.textContent = 'Copied';
    setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  });
}

function showResult(data) {
  const box = getOrCreateResultBox();
  box.innerHTML = `
    <div class="result-row">
      <span class="result-label">Short Link</span>
      <div class="result-value">
        <a href="${data.short}" target="_blank" rel="noopener noreferrer">${data.short}</a>
        <button type="button" class="copy-btn" data-copy="${data.short}">Copy</button>
      </div>
    </div>
    <div class="result-row">
      <span class="result-label">Tracker Code</span>
      <div class="result-value">
        <span class="result-code">${data.trackerCode}</span>
        <button type="button" class="copy-btn" data-copy="${data.trackerCode}">Copy</button>
      </div>
    </div>
    <div class="result-row">
      <span class="result-label">Tracker URL</span>
      <div class="result-value">
        <a href="${data.trackerUrl}" target="_blank" rel="noopener noreferrer">${data.trackerUrl}</a>
        <button type="button" class="copy-btn" data-copy="${data.trackerUrl}">Copy</button>
      </div>
    </div>
  `;

  box.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.copy, btn));
  });
}

if (form) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const original = urlInput.value.trim();
    const alias = aliasInput.value.trim() || generateRandomAlias();

    if (!original) {
      showError('Please enter a valid destination URL.');
      return;
    }

    const submitBtn = form.querySelector('.generate');
    const prevText = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.textContent = 'Generating...';

    try {
      const res = await fetch('/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ original, alias })
      });

      const data = await res.json();
      if (!res.ok) {
        showError(data.error || 'Failed to generate link.');
        return;
      }

      showResult(data);
    } catch {
      showError('Server not reachable. Make sure the backend is running.');
    } finally {
      submitBtn.disabled = false;
      submitBtn.innerHTML = prevText;
    }
  });
}
