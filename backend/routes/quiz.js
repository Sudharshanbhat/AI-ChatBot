const express = require('express');
const path = require('path');
const { appendJsonEntry, normalizeClientId } = require('../utils/jsonStore');
const { extractTopic } = require('../utils/topic');
const { generateQuiz } = require('../services/geminiService');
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

    const quiz = await generateQuiz(topic);
    const summary = `Generated 5 quiz questions on ${topic}.`;
    const entry = {
      id: `quiz-${Date.now()}`,
      clientId,
      type: 'quiz',
      message: rawTopic || topic,
      response: summary,
      data: { topic, quiz },
      timestamp: new Date().toISOString()
    };

    await appendJsonEntry(CHAT_FILE, entry, []);

    res.json({
      ok: true,
      summary,
      quiz,
      entry
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
