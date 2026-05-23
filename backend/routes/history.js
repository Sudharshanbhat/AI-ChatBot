const express = require('express');
const path = require('path');
const { normalizeClientId, readJsonFile, writeJsonFile } = require('../utils/jsonStore');
const { upsertUser } = require('../services/userService');

const router = express.Router();
const CHAT_FILE = path.join(__dirname, '..', 'data', 'chats.json');

router.get('/', async (req, res, next) => {
  try {
    const clientId = normalizeClientId(req.query.clientId);
    const displayName = String(req.query.displayName || 'Student').trim() || 'Student';

    await upsertUser({ clientId, displayName });

    const history = await readJsonFile(CHAT_FILE, []);
    const filteredHistory = clientId === 'anonymous'
      ? history
      : history.filter((entry) => entry.clientId === clientId);

    res.json({
      ok: true,
      history: filteredHistory
    });
  } catch (error) {
    next(error);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    const clientId = normalizeClientId(req.query.clientId || req.body?.clientId);
    const history = await readJsonFile(CHAT_FILE, []);
    const beforeCount = history.length;

    const nextHistory = clientId === 'anonymous'
      ? []
      : history.filter((entry) => entry.clientId !== clientId);

    await writeJsonFile(CHAT_FILE, nextHistory);

    res.json({
      ok: true,
      cleared: beforeCount - nextHistory.length
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
