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
  if (/Windows NT/i.test(ua)) os = 'Windows';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Unknown';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) browser = 'Opera';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  return { device, os, browser };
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
  links[cleanAlias] = {
    original,
    createdAt: Date.now()
  };
  writeLinks(links);

  const baseUrl = `${req.protocol}://${req.get('host')}`;
  res.json({
    alias: cleanAlias,
    original,
    short: `${baseUrl}/${cleanAlias}`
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

app.get('/api/clicks', (req, res) => {
  res.json(readClicks().slice(0, 50));
});

app.delete('/api/clicks', (req, res) => {
  writeClicks([]);
  res.json({ ok: true });
});

app.get('/:alias', (req, res) => {
  const links = readLinks();
  const entry = links[req.params.alias];

  if (!entry) {
    return res.status(404).send('<h1>404 - Short link not found</h1><p><a href="/">Go back to LinkForge</a></p>');
  }

  const forwarded = req.headers['x-forwarded-for'];
  const ip = (typeof forwarded === 'string' ? forwarded.split(',')[0].trim() : req.ip) || 'Unknown';
  const { device, os, browser } = parseUserAgent(req.headers['user-agent'] || '');

  const clicks = readClicks();
  clicks.unshift({
    alias: req.params.alias,
    ip,
    device,
    os,
    browser,
    timestamp: Date.now()
  });
  writeClicks(clicks.slice(0, 100));

  res.redirect(302, entry.original);
});

app.listen(PORT, () => {
  console.log(`LinkForge running at http://localhost:${PORT}`);
});
