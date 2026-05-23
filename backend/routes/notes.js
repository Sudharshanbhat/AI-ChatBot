const express = require('express');
const path = require('path');
const { appendJsonEntry, normalizeClientId } = require('../utils/jsonStore');
const { extractTopic } = require('../utils/topic');
const { generateNotes } = require('../services/geminiService');
const { touchUserActivity, upsertUser } = require('../services/userService');

const router = express.Router();
const CHAT_FILE = path.join(__dirname, '..', 'data', 'chats.json');

router.post('/', async (req, res, next) => {
  try {
    const rawTopic = String(req.body.topic || req.body.message || '').trim();
    const topic = extractTopic(rawTopic);
    const clientId = normalizeClientId(req.body.clientId);
    const displayName = String(req.body.displayName || 'Student').trim() || 'Student';

    if (!topic) {
      return res.status(400).json({ ok: false, error: 'Topic cannot be empty.' });
    }

    await upsertUser({ clientId, displayName });
    await touchUserActivity(clientId);

    const notes = await generateNotes(topic);
    const entry = {
      id: `notes-${Date.now()}`,
      clientId,
      type: 'notes',
      message: rawTopic || topic,
      response: notes,
      data: { topic },
      timestamp: new Date().toISOString()
    };

    await appendJsonEntry(CHAT_FILE, entry, []);

    res.json({
      ok: true,
      notes,
      entry
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
