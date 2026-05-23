# StudyMate AI

StudyMate AI is a fully functional student helper chatbot web application built with vanilla HTML, CSS, and JavaScript on the frontend and Node.js + Express on the backend.

It supports AI study answers, YouTube educational video search, short notes, quiz generation, voice input, voice response, responsive UI, and JSON-based persistence with no database.

## Features

- AI chat for study questions
- YouTube educational video search
- Notes generator
- Quiz generator with 5 MCQs
- Voice input using the Web Speech API
- Voice response using text-to-speech
- Chat history saved in local JSON files
- User profile data saved in local JSON files
- Modern responsive UI with glassmorphism and gradients
- Copy response buttons
- Typing indicator and loading spinner
- Dark mode toggle
- Enter-to-send support
- PDF upload UI placeholder

## Project Structure

```text
study-helper-chatbot/
├── frontend/
│   ├── index.html
│   ├── style.css
│   ├── script.js
│   └── assets/
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── .env.example
│   ├── data/
│   │   ├── chats.json
│   │   └── users.json
│   ├── routes/
│   │   ├── chat.js
│   │   ├── history.js
│   │   ├── youtube.js
│   │   ├── notes.js
│   │   └── quiz.js
│   ├── services/
│   │   ├── geminiService.js
│   │   ├── youtubeService.js
│   │   └── userService.js
│   └── utils/
│       ├── jsonStore.js
│       └── topic.js
└── README.md
```

## Requirements

- Node.js 18 or newer
- Google Gemini API key
- YouTube Data API v3 key
- A modern browser for Web Speech API support

## Setup

1. Open a terminal in the project root.
2. Install dependencies:

```bash
npm install
```

3. Copy `.env.example` to `.env` in the project root and fill in your API keys.

Example:

```env
PORT=3001
GEMINI_API_KEY=your_google_gemini_api_key_here
GEMINI_MODEL=gemini-1.5-flash
YOUTUBE_API_KEY=your_youtube_data_api_key_here
```

## Run

Start the app from the project root:

```bash
npm start
```

For development with automatic restarts:

```bash
npm run dev
```

Then open:

```text
http://localhost:3000
```

## API Endpoints

### POST /api/chat
Send a study question and get an AI answer.

Request body:

```json
{
  "message": "Explain DBMS normalization",
  "clientId": "optional-client-id",
  "displayName": "Student"
}
```

### GET /api/history
Returns chat history for the current client.

Example:

```text
/api/history?clientId=abc123
```

### DELETE /api/history
Clears saved chat history.

Example:

```text
/api/history?clientId=abc123
```

### GET /api/youtube?q=
Searches educational YouTube videos.

Example:

```text
/api/youtube?q=recursion&clientId=abc123
```

### POST /api/notes
Generates short study notes.

Request body:

```json
{
  "topic": "cloud computing",
  "clientId": "optional-client-id"
}
```

### POST /api/quiz
Generates 5 quiz questions.

Request body:

```json
{
  "topic": "DBMS",
  "clientId": "optional-client-id"
}
```

## JSON Storage

All saved data lives in local JSON files.

- `backend/data/chats.json` stores chat history
- `backend/data/users.json` stores lightweight user records

No database is used.

## Notes

- If the Gemini key is missing, study chat will return a real configuration error instead of a fake answer.
- YouTube search still falls back to search links when the YouTube key is missing.
- Voice input depends on browser support for the Web Speech API.
- Voice response uses the browser speech synthesis engine.
