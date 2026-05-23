const fs = require('fs/promises');
const path = require('path');

async function ensureJsonFile(filePath, fallbackData) {
  try {
    await fs.access(filePath);
  } catch {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(fallbackData, null, 2), 'utf8');
  }
}

async function readJsonFile(filePath, fallbackData = []) {
  await ensureJsonFile(filePath, fallbackData);

  try {
    const raw = await fs.readFile(filePath, 'utf8');
    if (!raw.trim()) {
      return fallbackData;
    }
    return JSON.parse(raw);
  } catch {
    await writeJsonFile(filePath, fallbackData);
    return fallbackData;
  }
}

async function writeJsonFile(filePath, data) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(data, null, 2), 'utf8');
  return data;
}

async function appendJsonEntry(filePath, entry, fallbackData = []) {
  const entries = await readJsonFile(filePath, fallbackData);
  entries.push(entry);
  await writeJsonFile(filePath, entries);
  return entry;
}

async function replaceJsonEntries(filePath, entries) {
  await writeJsonFile(filePath, entries);
  return entries;
}

function normalizeClientId(clientId) {
  return clientId && String(clientId).trim() ? String(clientId).trim() : 'anonymous';
}

module.exports = {
  appendJsonEntry,
  normalizeClientId,
  readJsonFile,
  replaceJsonEntries,
  writeJsonFile
};
