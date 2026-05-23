const express = require('express');
const path = require('path');
const { appendJsonEntry, normalizeClientId } = require('../utils/jsonStore');
const { extractTopic } = require('../utils/topic');
const { searchYouTubeVideos } = require('../services/youtubeService');
const { touchUserActivity, upsertUser } = require('../services/userService');

const router = express.Router();
const CHAT_FILE = path.join(__dirname, '..', 'data', 'chats.json');

router.get('/', async (req, res, next) => {
  try {
    const rawQuery = String(req.query.q || req.query.query || '').trim();
    const query = extractTopic(rawQuery);
    const clientId = normalizeClientId(req.query.clientId);
    const displayName = String(req.query.displayName || 'Student').trim() || 'Student';

    if (!query) {
      return res.status(400).json({ ok: false, error: 'Query cannot be empty.' });
    }

    await upsertUser({ clientId, displayName });
    await touchUserActivity(clientId);

    const videos = await searchYouTubeVideos(query);
    const summary = videos.length
      ? `Found ${videos.length} educational videos for "${query}".`
      : `No educational videos found for "${query}".`;

    const entry = {
      id: `youtube-${Date.now()}`,
      clientId,
      type: 'youtube',
      message: rawQuery || query,
      response: summary,
      data: { videos },
      timestamp: new Date().toISOString()
    };

    await appendJsonEntry(CHAT_FILE, entry, []);

    res.json({
      ok: true,
      summary,
      videos,
      entry
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
