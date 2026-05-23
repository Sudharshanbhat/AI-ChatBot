const express = require('express');
const path = require('path');
const { appendJsonEntry, normalizeClientId } = require('../utils/jsonStore');
const { generateChatResponse } = require('../services/geminiService');
const { touchUserActivity, upsertUser } = require('../services/userService');

const router = express.Router();
const CHAT_FILE = path.join(__dirname, '..', 'data', 'chats.json');

router.post('/', async (req, res, next) => {
  try {
    const message = String(req.body.message || '').trim();
    const clientId = normalizeClientId(req.body.clientId);
    const displayName = String(req.body.displayName || 'Student').trim() || 'Student';

    if (!message) {
      return res.status(400).json({ ok: false, error: 'Message cannot be empty.' });
    }

    await upsertUser({ clientId, displayName });
    await touchUserActivity(clientId);

    const reply = await generateChatResponse(message);
    const entry = {
      id: `chat-${Date.now()}`,
      clientId,
      type: 'chat',
      message,
      response: reply,
      timestamp: new Date().toISOString()
    };

    await appendJsonEntry(CHAT_FILE, entry, []);

    res.json({
      ok: true,
      reply,
      entry
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
