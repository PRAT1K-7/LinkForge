const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
app.set('trust proxy', true);
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'links.json');
const CLICKS_FILE = path.join(__dirname, 'clicks.json');

app.use(express.json());
app.use(express.static(__dirname));

function readLinks() {
  try {
    if (!fs.existsSync(DATA_FILE)) return {};
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return {};
  }
}

function writeLinks(links) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(links, null, 2));
}

function readClicks() {
  try {
    if (!fs.existsSync(CLICKS_FILE)) return [];
    return JSON.parse(fs.readFileSync(CLICKS_FILE, 'utf8'));
  } catch {
    return [];
  }
}

function writeClicks(clicks) {
  fs.writeFileSync(CLICKS_FILE, JSON.stringify(clicks, null, 2));
}

function parseUserAgent(ua = '') {
  const device = /Mobile|Android|iPhone|iPod/i.test(ua)
    ? 'Mobile'
    : /iPad|Tablet/i.test(ua)
      ? 'Tablet'
      : 'Desktop';

  let os = 'Unknown';
  if (/Windows NT 10\.0/i.test(ua)) os = 'Windows 10';
  else if (/Windows NT 6\.3/i.test(ua)) os = 'Windows 8.1';
  else if (/Windows NT 6\.1/i.test(ua)) os = 'Windows 7';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Android ([0-9.]+)/i.test(ua)) os = `Android ${ua.match(/Android ([0-9.]+)/i)[1]}`;
  else if (/iPhone OS ([0-9_]+)/i.test(ua)) os = `iOS ${ua.match(/iPhone OS ([0-9_]+)/i)[1].replace(/_/g, '.')}`;
  else if (/Mac OS X ([0-9_]+)/i.test(ua)) os = `macOS ${ua.match(/Mac OS X ([0-9_]+)/i)[1].replace(/_/g, '.')}`;
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown';
  const edg = ua.match(/Edg\/([0-9]+\.[0-9]+)/i);
  const opr = ua.match(/(?:OPR|Opera)\/([0-9]+\.[0-9]+)/i);
  const chrome = ua.match(/Chrome\/([0-9]+\.[0-9]+)/i);
  const firefox = ua.match(/Firefox\/([0-9]+\.[0-9]+)/i);
  const safari = ua.match(/Version\/([0-9]+\.[0-9]+).*Safari/i);

  if (edg) browser = `Edge ${edg[1]}`;
  else if (opr) browser = `Opera ${opr[1]}`;
  else if (chrome) browser = `Chrome ${chrome[1]}`;
  else if (firefox) browser = `Firefox ${firefox[1]}`;
  else if (safari) browser = `Safari ${safari[1]}`;

  return { device, os, browser };
}

function generateTrackerCode(length = 10) {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let code = '';
  for (let i = 0; i < length; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function isValidUrl(string) {
  try {
    const url = new URL(string);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

app.post('/api/links', (req, res) => {
  const { original, alias } = req.body;

  if (!original || !isValidUrl(original)) {
    return res.status(400).json({ error: 'Please enter a valid http:// or https:// URL.' });
  }

  const cleanAlias = String(alias || '')
    .trim()
    .replace(/[^a-zA-Z0-9-_.]/g, '-')
    .replace(/-+/g, '-');

  if (!cleanAlias) {
    return res.status(400).json({ error: 'Alias cannot be empty.' });
  }

  const links = readLinks();
  const trackerCode = generateTrackerCode();
  links[cleanAlias] = {
    original,
    trackerCode,
    createdAt: Date.now()
  };
  writeLinks(links);

  const baseUrl = (process.env.PUBLIC_BASE_URL || 'https://weather.3cm.us').replace(/\/+$/, '');
  res.json({
    alias: cleanAlias,
    original,
    short: `${baseUrl}/${cleanAlias}`,
    trackerCode,
    trackerUrl: `${baseUrl}/track/${trackerCode}`
  });
});

app.get('/api/links', (req, res) => {
  const links = readLinks();
  const baseUrl = `${req.protocol}://${req.get('host')}`;
  const list = Object.entries(links)
    .map(([alias, data]) => ({
      alias,
      original: data.original,
      short: `${baseUrl}/${alias}`,
      createdAt: data.createdAt
    }))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20);

  res.json(list);
});

app.get('/track/:code', (req, res) => {
  const links = readLinks();
  const match = Object.entries(links).find(([, data]) => data.trackerCode === req.params.code);

  if (!match) {
    return res.status(404).send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Tracker Not Found — LinkForge</title>
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <main class="container" style="padding-block: 100px; text-align: center;">
    <h1 style="font-size: 48px;">404</h1>
    <p style="margin-top: 16px; color: #a0a0a0;">Tracker code not found.</p>
    <a href="/" class="button button-small" style="margin-top: 32px;">Back to LinkForge</a>
  </main>
</body>
</html>`);
  }

  const [alias, linkData] = match;
  const clicks = readClicks().filter((c) => c.alias === alias);

  const rowsHtml = clicks.length === 0
    ? '<div class="track-empty">No visits recorded yet.</div>'
    : clicks.map((c) => {
        const time = new Date(c.timestamp).toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          year: '2-digit',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        }) + ' IST';
        return `
          <article class="track-card">
            <div class="track-card-head">
              <span class="track-date">${time}</span>
              <span class="track-badge">${c.device || 'Desktop'}</span>
            </div>
            <dl class="track-grid">
              <div><dt>Operating System</dt><dd>${c.os || c.platform || 'Unknown'}</dd></div>
              <div><dt>Browser</dt><dd>${c.browser || 'Unknown'}</dd></div>
              <div><dt>Screen Size</dt><dd>${c.screenSize || 'Unknown'}</dd></div>
              <div><dt>Time Zone</dt><dd>${c.timezone || 'Unknown'}</dd></div>
              <div><dt>Language</dt><dd>${c.language || 'Unknown'}</dd></div>
            </dl>
          </article>
        `;
      }).join('');

  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Analytics /${alias} — LinkForge</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&display=swap" rel="stylesheet">
  <link rel="stylesheet" href="/style.css" />
  <style>
    .track-page { padding-block: 64px 100px; max-width: 920px; }
    .track-header { border-bottom: 2px solid #fff; padding-bottom: 32px; margin-bottom: 40px; }
    .track-header .eyebrow { margin-bottom: 16px; }
    .track-header h1 { font-size: clamp(32px, 5vw, 56px); margin-top: 0; word-break: break-all; }
    .track-dest { margin-top: 12px; color: #a0a0a0; font-size: 14px; font-weight: 600; word-break: break-all; }
    .track-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin-bottom: 36px; }
    .stat-box { border: 2px solid #fff; background: #161616; padding: 20px; }
    .stat-label { color: #a0a0a0; font-size: 10px; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; }
    .stat-value { margin-top: 8px; font-size: 28px; font-weight: 900; }
    .track-list { display: grid; gap: 20px; }
    .track-card { border: 2px solid #fff; background: #161616; padding: 24px; }
    .track-card-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding-bottom: 14px; margin-bottom: 18px; border-bottom: 2px solid #222; }
    .track-date { font-size: 13px; font-weight: 700; color: #fff; }
    .track-badge { padding: 4px 10px; background: #fff; color: #111; font-size: 10px; font-weight: 900; letter-spacing: 1px; text-transform: uppercase; }
    .track-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 16px; margin: 0; }
    .track-grid dt { color: #a0a0a0; font-size: 10px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; }
    .track-grid dd { margin: 4px 0 0; font-size: 14px; font-weight: 600; color: #fff; word-break: break-word; }
    .track-empty { border: 2px solid #fff; background: #161616; padding: 40px; text-align: center; color: #a0a0a0; font-size: 14px; font-weight: 600; }
    .track-actions { margin-top: 40px; display: flex; gap: 16px; flex-wrap: wrap; }
  </style>
</head>
<body>
  <header class="site-header">
    <div class="header-inner container">
      <a class="brand" href="/"><span>LinkForge</span></a>
      <div class="header-actions">
        <button type="button" class="button button-small" onclick="window.location.reload()">Refresh</button>
        <a class="button button-small" href="/">Back to Home</a>
      </div>
    </div>
  </header>
  <main class="container track-page">
    <div class="track-header">
      <span class="eyebrow">Link Analytics</span>
      <h1>/${alias}</h1>
      <p class="track-dest">→ ${linkData.original}</p>
    </div>
    <section class="track-stats">
      <div class="stat-box">
        <div class="stat-label">Total Clicks</div>
        <div class="stat-value">${clicks.length}</div>
      </div>
      <div class="stat-box">
        <div class="stat-label">Tracker Code</div>
        <div class="stat-value" style="font-size: 20px; word-break: break-all;">${req.params.code}</div>
      </div>
    </section>
    <section class="track-list">
      ${rowsHtml}
    </section>
    <div class="track-actions">
      <a href="/" class="button button-small">← Back to LinkForge</a>
    </div>
  </main>
</body>
</html>`);
});

app.get('/api/clicks', (req, res) => {
  res.json(readClicks().slice(0, 50));
});

app.delete('/api/clicks', (req, res) => {
  writeClicks([]);
  res.json({ ok: true });
});

app.post('/api/track/:id', (req, res) => {
  const clicks = readClicks();
  const click = clicks.find((c) => c.id === req.params.id);
  if (click) {
    click.screenSize = req.body.screenSize || 'Unknown';
    click.timezone = req.body.timezone || 'Unknown';
    click.language = req.body.language || 'Unknown';
    if (req.body.os) click.os = req.body.os;
    writeClicks(clicks);
  }
  res.json({ ok: true });
});

app.get('/:alias', async (req, res) => {
  const links = readLinks();
  const entry = links[req.params.alias];

  if (!entry) {
    return res.status(404).send('<h1>404 - Short link not found</h1><p><a href="/">Go back to LinkForge</a></p>');
  }

  const useragent = req.headers['user-agent'] || 'Unknown';
  const { device, os, browser } = parseUserAgent(useragent);

  const clickId = generateTrackerCode(12);
  const clicks = readClicks();
  clicks.unshift({
    id: clickId,
    alias: req.params.alias,
    device,
    os,
    browser,
    screenSize: 'Unknown',
    timezone: 'Unknown',
    language: req.headers['accept-language'] ? req.headers['accept-language'].split(',')[0] : 'Unknown',
    timestamp: Date.now()
  });
  writeClicks(clicks.slice(0, 100));

  const target = JSON.stringify(entry.original);
  res.send(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Redirecting...</title></head>
<body>
<script>
  (function () {
    var redirected = false;
    function go() {
      if (redirected) return;
      redirected = true;
      window.location.replace(${target});
    }
    function send(osValue) {
      try {
        var data = {
          screenSize: window.screen.width + 'x' + window.screen.height,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown',
          language: navigator.language || 'Unknown'
        };
        if (osValue) data.os = osValue;
        navigator.sendBeacon('/api/track/${clickId}', new Blob([JSON.stringify(data)], { type: 'application/json' }));
      } catch (e) {}
      go();
    }
    if (navigator.userAgentData && navigator.userAgentData.getHighEntropyValues) {
      var timer = setTimeout(function () { send(); }, 150);
      navigator.userAgentData.getHighEntropyValues(['platform', 'platformVersion'])
        .then(function (ua) {
          clearTimeout(timer);
          var osName = '';
          if (ua.platform === 'Windows' && ua.platformVersion) {
            var major = parseInt(ua.platformVersion.split('.')[0], 10);
            osName = major >= 13 ? 'Windows 11' : major > 0 ? 'Windows 10' : 'Windows';
          } else if (ua.platform && ua.platformVersion) {
            osName = ua.platform + ' ' + ua.platformVersion.split('.')[0];
          }
          send(osName);
        })
        .catch(function () {
          clearTimeout(timer);
          send();
        });
    } else {
      send();
    }
  })();
</script>
<noscript><meta http-equiv="refresh" content="0;url=${entry.original}"></noscript>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`LinkForge running at http://localhost:${PORT}`);
});
