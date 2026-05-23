const express = require('express');
const multer = require('multer');
const path = require('path');
const { appendJsonEntry, normalizeClientId } = require('../utils/jsonStore');
const { analyzePdfUpload } = require('../services/pdfService');
const { touchUserActivity, upsertUser } = require('../services/userService');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 20 * 1024 * 1024
  }
});
const CHAT_FILE = path.join(__dirname, '..', 'data', 'chats.json');

router.post('/analyze', upload.single('pdf'), async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ ok: false, error: 'Please upload a PDF file.' });
    }

    const isPdf = req.file.mimetype === 'application/pdf' || req.file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      return res.status(400).json({ ok: false, error: 'Only PDF files are supported.' });
    }

    const clientId = normalizeClientId(req.body.clientId);
    const displayName = String(req.body.displayName || 'Student').trim() || 'Student';

    await upsertUser({ clientId, displayName });
    await touchUserActivity(clientId);

    const result = await analyzePdfUpload({
      buffer: req.file.buffer,
      fileName: req.file.originalname
    });

    const entry = {
      id: `pdf-${Date.now()}`,
      clientId,
      type: 'pdf',
      message: req.file.originalname,
      response: result.analysis.summary,
      data: {
        fileName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
        pageCount: result.pageCount,
        textLength: result.textLength,
        analysis: result.analysis
      },
      timestamp: new Date().toISOString()
    };

    await appendJsonEntry(CHAT_FILE, entry, []);

    res.json({
      ok: true,
      entry,
      result
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
