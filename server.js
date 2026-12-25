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

async function lookupIpInfo(ip) {
  try {
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=isp,city,regionName,country`);
    if (!res.ok) return { isp: 'Unknown', area: 'Unknown' };
    const data = await res.json();
    const parts = [data.city, data.regionName, data.country].filter(Boolean);
    return {
      isp: data.isp || 'Unknown',
      area: parts.length ? parts.join(', ') : 'Unknown'
    };
  } catch {
    return { isp: 'Unknown', area: 'Unknown' };
  }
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
    return res.status(404).send('<h1>404 - Tracker not found</h1><p><a href="/">Go back to LinkForge</a></p>');
  }

  const [alias, linkData] = match;
  const clicks = readClicks().filter((c) => c.alias === alias);

  const rowsHtml = clicks.length === 0
    ? '<p class="empty">No visits recorded yet.</p>'
    : clicks.map((c) => {
        const time = new Date(c.timestamp).toLocaleString('en-US', {
          year: '2-digit',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit'
        });
        return `
          <div class="card">
            <table class="click-table">
              <tr><th>date</th><td>${time}</td></tr>
              <tr><th>ip</th><td>${c.ip || 'Unknown'}</td></tr>
              <tr><th>rough area</th><td>${c.area || 'Unknown'}</td></tr>
              <tr><th>device type</th><td>${c.device || 'Unknown'}</td></tr>
              <tr><th>operating system</th><td>${c.os || c.platform || 'Unknown'}</td></tr>
              <tr><th>browser version</th><td>${c.browser || 'Unknown'}</td></tr>
              <tr><th>screen size</th><td>${c.screenSize || 'Unknown'}</td></tr>
              <tr><th>time zone</th><td>${c.timezone || 'Unknown'}</td></tr>
              <tr><th>language</th><td>${c.language || 'Unknown'}</td></tr>
              <tr><th>isp</th><td>${c.isp || 'Unknown'}</td></tr>
              <tr><th>useragent</th><td class="ua-cell">${c.useragent || 'Unknown'}</td></tr>
            </table>
          </div>
        `;
      }).join('');

  res.send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Tracker /${alias} — LinkForge</title>
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <main class="container">
    <header class="header">
      <div class="logo"><span>🔗</span><span>LinkForge Tracker</span></div>
      <p class="subtitle">Tracking <strong style="color:var(--accent)">/${alias}</strong> → ${linkData.original}</p>
    </header>
    ${rowsHtml}
    <a href="/" class="primary-btn" style="text-decoration:none;display:block;">← Back to LinkForge</a>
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

  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip) || 'Unknown';
  const useragent = req.headers['user-agent'] || 'Unknown';
  const { device, os, browser } = parseUserAgent(useragent);
  const { isp, area } = await lookupIpInfo(ip);

  const clickId = generateTrackerCode(12);
  const clicks = readClicks();
  clicks.unshift({
    id: clickId,
    alias: req.params.alias,
    ip,
    area,
    device,
    os,
    browser,
    isp,
    useragent,
    screenSize: 'Pending...',
    timezone: 'Pending...',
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
  try {
    var dpr = window.devicePixelRatio || 1;
    var payload = JSON.stringify({
      screenSize: Math.round(window.screen.width * dpr) + 'x' + Math.round(window.screen.height * dpr),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown',
      language: navigator.language || 'Unknown'
    });
    navigator.sendBeacon('/api/track/${clickId}', new Blob([payload], { type: 'application/json' }));
  } catch (e) {}
  window.location.replace(${target});
</script>
<noscript><meta http-equiv="refresh" content="0;url=${entry.original}"></noscript>
</body>
</html>`);
});

app.listen(PORT, () => {
  console.log(`LinkForge running at http://localhost:${PORT}`);
});
