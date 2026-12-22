const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'links.json');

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

app.get('/:alias', (req, res) => {
  const links = readLinks();
  const entry = links[req.params.alias];

  if (!entry) {
    return res.status(404).send('<h1>404 - Short link not found</h1><p><a href="/">Go back to LinkForge</a></p>');
  }

  res.redirect(302, entry.original);
});

app.listen(PORT, () => {
  console.log(`LinkForge running at http://localhost:${PORT}`);
});
