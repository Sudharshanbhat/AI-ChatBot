const path = require('path');
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const chatRoutes = require('./routes/chat');
const historyRoutes = require('./routes/history');
const youtubeRoutes = require('./routes/youtube');
const notesRoutes = require('./routes/notes');
const quizRoutes = require('./routes/quiz');
const pdfRoutes = require('./routes/pdf');

const app = express();
const port = process.env.PORT || 3000;
const rootDir = path.resolve(__dirname, '..');
const frontendDir = path.join(rootDir, 'frontend');

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(frontendDir));

app.use('/api/chat', chatRoutes);
app.use('/api/history', historyRoutes);
app.use('/api/youtube', youtubeRoutes);
app.use('/api/notes', notesRoutes);
app.use('/api/quiz', quizRoutes);
app.use('/api/pdf', pdfRoutes);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'StudyMate AI backend' });
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(frontendDir, 'index.html'));
});

app.use((err, _req, res, _next) => {
  console.error('Unhandled server error:', err);
  const statusCode = err.statusCode || 500;
  res.status(statusCode).json({
    ok: false,
    error: err.message || 'Something went wrong on the server. Please try again.'
  });
});

async function startServer(preferredPort) {
  let currentPort = Number(preferredPort) || 3000;

  for (;;) {
    try {
      await new Promise((resolve, reject) => {
        const server = app.listen(currentPort);

        server.once('listening', () => {
          console.log(`StudyMate AI server is running on http://localhost:${currentPort}`);
          resolve();
        });

        server.once('error', reject);
      });

      return;
    } catch (error) {
      if (error.code === 'EADDRINUSE') {
        console.warn(`Port ${currentPort} is busy, trying ${currentPort + 1}...`);
        currentPort += 1;
        continue;
      }

      throw error;
    }
  }
}

startServer(port).catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
