const API = {
  chat: '/api/chat',
  history: '/api/history',
  youtube: '/api/youtube',
  notes: '/api/notes',
  quiz: '/api/quiz',
  pdf: '/api/pdf/analyze'
};

const state = {
  clientId: getOrCreateClientId(),
  displayName: getOrCreateDisplayName(),
  history: [],
  darkMode: false,
  voiceReply: false,
  isLoading: false,
  recognition: null,
  isListening: false,
  pdfObjectUrls: []
};

const elements = {};
let welcomeVisible = true;

document.addEventListener('DOMContentLoaded', init);

async function init() {
  cacheElements();
  bindEvents();
  initializeTheme();
  initializeVoiceReply();
  initializeSpeechRecognition();
  autoResizeTextarea();

  try {
    await loadHistory();
  } catch (error) {
    showToast('History unavailable', error.message || 'Unable to load saved chats.', 'error');
    renderWelcomeOnly();
  }

  elements.messageInput.focus();
  window.addEventListener('beforeunload', revokeAllPdfObjectUrls);
}

function cacheElements() {
  elements.sidebar = document.getElementById('sidebar');
  elements.sidebarToggle = document.getElementById('sidebarToggle');
  elements.newChatBtn = document.getElementById('newChatBtn');
  elements.clearHistoryBtn = document.getElementById('clearHistoryBtn');
  elements.historyList = document.getElementById('historyList');
  elements.historyCount = document.getElementById('historyCount');
  elements.conversation = document.getElementById('conversation');
  elements.welcomeCard = document.getElementById('welcomeCard');
  elements.messageInput = document.getElementById('messageInput');
  elements.sendBtn = document.getElementById('sendBtn');
  elements.statusPill = document.getElementById('statusPill');
  elements.darkToggle = document.getElementById('darkToggle');
  elements.pdfBtn = document.getElementById('pdfBtn');
  elements.pdfInput = document.getElementById('pdfInput');
  elements.micBtn = document.getElementById('micBtn');
  elements.featureTags = Array.from(document.querySelectorAll('.feature-tag'));
  elements.loadingOverlay = document.getElementById('loadingOverlay');
  elements.toastStack = document.getElementById('toastStack');
  elements.voiceReplyToggle = document.getElementById('voiceReplyToggle');
}

function bindEvents() {
  elements.sidebarToggle.addEventListener('click', () => {
    elements.sidebar.classList.toggle('open');
  });

  elements.newChatBtn.addEventListener('click', startNewChat);
  elements.clearHistoryBtn.addEventListener('click', clearHistory);
  elements.sendBtn.addEventListener('click', handleSend);
  elements.darkToggle.addEventListener('change', handleThemeChange);
  elements.pdfBtn.addEventListener('click', () => elements.pdfInput.click());
  elements.pdfInput.addEventListener('change', handlePdfSelection);
  elements.micBtn.addEventListener('click', toggleSpeechRecognition);
  elements.voiceReplyToggle.addEventListener('click', toggleVoiceReply);
  elements.featureTags.forEach((button) => {
    button.addEventListener('click', () => handleFeatureShortcut(button.dataset.feature));
  });

  elements.messageInput.addEventListener('input', autoResizeTextarea);
  elements.messageInput.addEventListener('keydown', handleMessageKeydown);

  window.addEventListener('resize', () => {
    if (window.innerWidth > 980) {
      elements.sidebar.classList.remove('open');
    }
  });
}

function initializeTheme() {
  state.darkMode = localStorage.getItem('studymate-theme') === 'dark';
  applyTheme();
}

function initializeVoiceReply() {
  state.voiceReply = localStorage.getItem('studymate-voice-reply') === 'true';
  updateVoiceReplyButton();
}

function initializeSpeechRecognition() {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    elements.micBtn.disabled = true;
    elements.micBtn.textContent = 'Voice input unavailable';
    return;
  }

  state.recognition = new SpeechRecognition();
  state.recognition.lang = 'en-US';
  state.recognition.interimResults = false;
  state.recognition.continuous = false;

  state.recognition.addEventListener('result', (event) => {
    const transcript = Array.from(event.results)
      .map((result) => result[0].transcript)
      .join(' ')
      .trim();

    if (transcript) {
      elements.messageInput.value = transcript;
      autoResizeTextarea();
      showToast('Voice input captured', 'Speech was converted to text.', 'success');
    }
  });

  state.recognition.addEventListener('end', () => {
    state.isListening = false;
    elements.micBtn.classList.remove('is-listening');
    elements.micBtn.textContent = '🎙 Voice input';
  });

  state.recognition.addEventListener('error', () => {
    state.isListening = false;
    elements.micBtn.classList.remove('is-listening');
    elements.micBtn.textContent = '🎙 Voice input';
    showToast('Voice input error', 'Your browser stopped speech recognition.', 'error');
  });
}

function getOrCreateClientId() {
  const storageKey = 'studymate-client-id';
  let clientId = localStorage.getItem(storageKey);

  if (!clientId) {
    clientId = window.crypto?.randomUUID?.() || `client-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    localStorage.setItem(storageKey, clientId);
  }

  return clientId;
}

function getOrCreateDisplayName() {
  const storageKey = 'studymate-display-name';
  let displayName = localStorage.getItem(storageKey);

  if (!displayName) {
    displayName = 'Student';
    localStorage.setItem(storageKey, displayName);
  }

  return displayName;
}

async function loadHistory() {
  setStatus('Loading history');
  const response = await fetch(`${API.history}?clientId=${encodeURIComponent(state.clientId)}&displayName=${encodeURIComponent(state.displayName)}`);

  if (!response.ok) {
    throw new Error('Could not load history from the server.');
  }

  const data = await response.json();
  state.history = Array.isArray(data.history) ? data.history : [];
  renderHistory();
  renderConversationFromHistory();
  setStatus(state.history.length ? 'History loaded' : 'Ready');
}

function renderHistory() {
  const recentHistory = state.history.slice(-10).reverse();
  elements.historyCount.textContent = String(state.history.length);
  elements.historyList.innerHTML = '';

  if (!recentHistory.length) {
    const empty = document.createElement('div');
    empty.className = 'history-item';
    empty.innerHTML = '<div class="history-item-snippet">No saved chats yet. Start the first conversation.</div>';
    elements.historyList.appendChild(empty);
    return;
  }

  recentHistory.forEach((entry) => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'history-item';
    item.dataset.entryId = entry.id;

    const title = document.createElement('div');
    title.className = 'history-item-title';
    title.innerHTML = `<span>${escapeHtml(getEntryLabel(entry.type))}</span><span class="history-type">${escapeHtml(entry.type)}</span>`;

    const snippet = document.createElement('div');
    snippet.className = 'history-item-snippet';
    snippet.textContent = truncateText(entry.message || entry.response || 'Conversation item');

    const time = document.createElement('div');
    time.className = 'history-item-time';
    time.textContent = formatTime(entry.timestamp);

    item.append(title, snippet, time);
    item.addEventListener('click', () => scrollToEntry(entry.id));
    elements.historyList.appendChild(item);
  });
}

function renderConversationFromHistory() {
  elements.conversation.innerHTML = '';

  if (!state.history.length) {
    renderWelcomeOnly();
    return;
  }

  hideWelcome();
  state.history.forEach((entry) => {
    const exchange = createExchangeNode(entry);
    elements.conversation.appendChild(exchange);
  });

  scrollConversationToBottom();
}

function renderWelcomeOnly() {
  elements.conversation.innerHTML = '';
  showWelcome();
}

function showWelcome() {
  if (elements.welcomeCard) {
    elements.welcomeCard.style.display = 'grid';
  }
  welcomeVisible = true;
}

function hideWelcome() {
  if (elements.welcomeCard) {
    elements.welcomeCard.style.display = 'none';
  }
  welcomeVisible = false;
}

function startNewChat() {
  revokeAllPdfObjectUrls();
  elements.conversation.innerHTML = '';
  showWelcome();
  elements.messageInput.value = '';
  autoResizeTextarea();
  elements.messageInput.focus();
  showToast('New chat started', 'The screen is ready for a fresh question.', 'success');
  setStatus('Ready');
}

function handleFeatureShortcut(feature) {
  const shortcuts = {
    chat: () => {
      elements.messageInput.value = '';
      autoResizeTextarea();
      elements.messageInput.focus();
      showToast('Chat ready', 'Type any study question to begin.', 'success');
    },
    notes: () => {
      elements.messageInput.value = 'Generate short notes on ';
      autoResizeTextarea();
      elements.messageInput.focus();
      showToast('Notes shortcut', 'Add your topic and send the request.', 'success');
    },
    quiz: () => {
      elements.messageInput.value = 'Create a 5-question quiz on ';
      autoResizeTextarea();
      elements.messageInput.focus();
      showToast('Quiz shortcut', 'Ask for multiple choice questions on a topic.', 'success');
    },
    youtube: () => {
      elements.messageInput.value = 'Find the best YouTube videos about ';
      autoResizeTextarea();
      elements.messageInput.focus();
      showToast('YouTube shortcut', 'Add a topic and search for tutorials.', 'success');
    },
    voice: () => {
      toggleSpeechRecognition();
    }
  };

  const shortcut = shortcuts[feature];
  if (shortcut) {
    shortcut();
  }
}

async function clearHistory() {
  if (!window.confirm('Clear your saved chat history?')) {
    return;
  }

  revokeAllPdfObjectUrls();
  setLoading(true, 'Clearing history');

  try {
    const response = await fetch(`${API.history}?clientId=${encodeURIComponent(state.clientId)}`, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ clientId: state.clientId })
    });

    if (!response.ok) {
      throw new Error('Failed to clear history.');
    }

    state.history = [];
    renderHistory();
    renderWelcomeOnly();
    showToast('History cleared', 'All saved chats for this profile were removed.', 'success');
    setStatus('Ready');
  } catch (error) {
    showToast('Clear history failed', error.message || 'Could not clear chat history.', 'error');
  } finally {
    setLoading(false);
  }
}

function handleThemeChange() {
  state.darkMode = elements.darkToggle.checked;
  localStorage.setItem('studymate-theme', state.darkMode ? 'dark' : 'light');
  applyTheme();
}

function applyTheme() {
  document.body.classList.toggle('theme-dark', state.darkMode);
  elements.darkToggle.checked = state.darkMode;
}

function toggleVoiceReply() {
  state.voiceReply = !state.voiceReply;
  localStorage.setItem('studymate-voice-reply', String(state.voiceReply));
  updateVoiceReplyButton();
  showToast('Voice reply updated', state.voiceReply ? 'AI answers will be spoken aloud.' : 'Text-only replies are now active.', 'success');
}

function updateVoiceReplyButton() {
  elements.voiceReplyToggle.textContent = `Voice reply: ${state.voiceReply ? 'On' : 'Off'}`;
  elements.voiceReplyToggle.setAttribute('aria-pressed', String(state.voiceReply));
}

function toggleSpeechRecognition() {
  if (!state.recognition) {
    showToast('Voice input unavailable', 'Your browser does not support speech recognition.', 'error');
    return;
  }

  if (state.isListening) {
    state.recognition.stop();
    return;
  }

  try {
    state.isListening = true;
    elements.micBtn.classList.add('is-listening');
    elements.micBtn.textContent = 'Listening...';
    state.recognition.start();
    showToast('Listening', 'Speak clearly and your words will appear in the box.', 'success');
  } catch (error) {
    state.isListening = false;
    elements.micBtn.classList.remove('is-listening');
    elements.micBtn.textContent = '🎙 Voice input';
    showToast('Voice input error', error.message || 'Unable to start speech recognition.', 'error');
  }
}

function handlePdfSelection() {
  const file = elements.pdfInput.files?.[0];
  if (!file) {
    return;
  }

  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    showToast('Invalid file', 'Please select a PDF file.', 'error');
    elements.pdfInput.value = '';
    return;
  }

  if (file.size > 20 * 1024 * 1024) {
    showToast('File too large', 'Please upload a PDF smaller than 20 MB.', 'error');
    elements.pdfInput.value = '';
    return;
  }

  analyzeUploadedPdf(file);
  elements.pdfInput.value = '';
}

async function analyzeUploadedPdf(file) {
  const objectUrl = URL.createObjectURL(file);
  state.pdfObjectUrls.push(objectUrl);

  const exchange = document.createElement('article');
  exchange.className = 'exchange';
  exchange.dataset.entryId = `pdf-${Date.now()}`;
  exchange.appendChild(createPdfPreviewBubble(file, objectUrl));

  const typingNode = createTypingNode();
  exchange.appendChild(typingNode);
  elements.conversation.appendChild(exchange);
  hideWelcome();
  scrollConversationToBottom();

  setLoading(true, 'Analyzing PDF');

  try {
    const analysisData = await uploadPdfForAnalysis(file);
    typingNode.remove();

    const analysisBubble = createPdfAnalysisBubble(analysisData.result.analysis, {
      fileName: file.name,
      pageCount: analysisData.result.pageCount,
      size: file.size
    });
    exchange.appendChild(analysisBubble);

    state.history.push(analysisData.entry);
    renderHistory();
    scrollConversationToBottom();
    speakIfEnabled({ summary: analysisData.result.analysis.summary }, 'pdf');
    setStatus('PDF analyzed');
  } catch (error) {
    typingNode.remove();
    renderErrorBubble(exchange, error.message || 'Could not analyze the PDF.');
    showToast('PDF analysis failed', error.message || 'Could not analyze the PDF.', 'error');
    setStatus('Error');
  } finally {
    setLoading(false);
  }
}

async function uploadPdfForAnalysis(file) {
  const formData = new FormData();
  formData.append('pdf', file);
  formData.append('clientId', state.clientId);
  formData.append('displayName', state.displayName);

  const response = await fetch(API.pdf, {
    method: 'POST',
    body: formData
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'The server could not analyze the uploaded PDF.');
  }

  return data;
}

function handleMessageKeydown(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    handleSend();
  }
}

async function handleSend() {
  const rawMessage = elements.messageInput.value.trim();
  if (!rawMessage || state.isLoading) {
    return;
  }

  const intent = determineIntent(rawMessage);
  const exchange = appendPendingExchange(rawMessage);
  const typingNode = createTypingNode();
  exchange.appendChild(typingNode);
  elements.conversation.appendChild(exchange);
  hideWelcome();
  scrollConversationToBottom();

  elements.messageInput.value = '';
  autoResizeTextarea();
  setLoading(true, `Running ${intent.type}`);

  try {
    const responseData = await submitIntent(intent, rawMessage);
    typingNode.remove();
    renderServerResponse(exchange, responseData, intent);
    state.history.push(responseData.entry);
    renderHistory();
    scrollConversationToBottom();
    speakIfEnabled(responseData, intent.type);
    setStatus(getStatusForIntent(intent.type));
  } catch (error) {
    typingNode.remove();
    renderErrorBubble(exchange, error.message || 'Something went wrong while processing the request.');
    showToast('Request failed', error.message || 'Could not complete the request.', 'error');
    setStatus('Error');
  } finally {
    setLoading(false);
  }
}

function determineIntent(message) {
  const lower = message.toLowerCase();

  if (/(quiz|mcq|multiple choice)/i.test(lower)) {
    return {
      type: 'quiz',
      endpoint: API.quiz,
      method: 'POST',
      payload: { topic: extractTopicFromMessage(message), clientId: state.clientId, displayName: state.displayName }
    };
  }

  if (/(notes?|summary|summarize|revise|short notes)/i.test(lower)) {
    return {
      type: 'notes',
      endpoint: API.notes,
      method: 'POST',
      payload: { topic: extractTopicFromMessage(message), clientId: state.clientId, displayName: state.displayName }
    };
  }

  if (/(youtube|video|videos|tutorial|watch|best video|best videos)/i.test(lower)) {
    return {
      type: 'youtube',
      endpoint: `${API.youtube}?q=${encodeURIComponent(extractTopicFromMessage(message))}&clientId=${encodeURIComponent(state.clientId)}&displayName=${encodeURIComponent(state.displayName)}`,
      method: 'GET',
      payload: null
    };
  }

  return {
    type: 'chat',
    endpoint: API.chat,
    method: 'POST',
    payload: { message, clientId: state.clientId, displayName: state.displayName }
  };
}

function extractTopicFromMessage(message) {
  const cleaned = message
    .replace(/^(generate|create|make|write|get me|give me|show me|find me|search for|search|best|watch)\b[:\-]?\s*/i, '')
    .replace(/^(notes on|notes about|quiz on|quiz about|video on|video for|tutorial on|summary of|summarize|explain)\b[:\-]?\s*/i, '')
    .replace(/^(on|about|for)\b\s*/i, '')
    .trim();

  return cleaned || message.trim();
}

async function submitIntent(intent, originalMessage) {
  const options = {
    method: intent.method,
    headers: {
      'Content-Type': 'application/json'
    }
  };

  if (intent.method !== 'GET') {
    options.body = JSON.stringify(intent.payload);
  }

  const response = await fetch(intent.endpoint, options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'The server could not process that request.');
  }

  if (intent.type === 'youtube') {
    return {
      entry: data.entry,
      videos: data.videos || [],
      summary: data.summary || `Found videos for ${originalMessage}.`
    };
  }

  if (intent.type === 'quiz') {
    return {
      entry: data.entry,
      quiz: data.quiz || [],
      summary: data.summary || `Generated quiz on ${originalMessage}.`
    };
  }

  if (intent.type === 'notes') {
    return {
      entry: data.entry,
      notes: data.notes || '',
      summary: data.notes || `Generated notes on ${originalMessage}.`
    };
  }

  return {
    entry: data.entry,
    reply: data.reply || data.response || 'No response available.',
    summary: data.reply || data.response || 'No response available.'
  };
}

function appendPendingExchange(message) {
  const exchange = document.createElement('article');
  exchange.className = 'exchange';

  const userBubble = document.createElement('div');
  userBubble.className = 'bubble user-bubble';
  userBubble.innerHTML = `
    <div class="avatar user-avatar">U</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">You</span>
        <span class="bubble-time">Just now</span>
      </div>
      <div class="bubble-text"></div>
    </div>
  `;
  userBubble.querySelector('.bubble-text').textContent = message;

  exchange.appendChild(userBubble);
  return exchange;
}

function createTypingNode() {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble';
  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">StudyMate AI</span>
        <span class="bubble-time">typing...</span>
      </div>
      <div class="bubble-text">
        <span class="typing-dots"><span></span><span></span><span></span></span>
      </div>
    </div>
  `;
  return bubble;
}

function renderServerResponse(exchange, data, intent) {
  if (intent.type === 'youtube') {
    exchange.appendChild(createYoutubeBubble(data.videos || [], data.summary || 'YouTube results loaded.'));
    return;
  }

  if (intent.type === 'quiz') {
    exchange.appendChild(createQuizBubble(data.quiz || [], data.summary || 'Quiz generated.'));
    return;
  }

  if (intent.type === 'notes') {
    exchange.appendChild(createTextResponseBubble(intent.type, data.notes || data.summary || 'Notes generated.'));
    return;
  }

  if (intent.type === 'pdf') {
    exchange.appendChild(createPdfAnalysisBubble(data.analysis || data, {
      fileName: data.fileName || 'Uploaded PDF',
      pageCount: data.pageCount,
      size: data.size
    }));
    return;
  }

  exchange.appendChild(createTextResponseBubble(intent.type, data.reply || data.summary || 'No response available.'));
}

function createTextResponseBubble(type, text) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble';
  const roleLabel = type === 'youtube'
    ? 'YouTube search'
    : type === 'quiz'
      ? 'Quiz'
      : 'StudyMate AI';
  const formatted = text;
  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">${escapeHtml(roleLabel)}</span>
        <div class="bubble-actions">
          <button class="mini-btn copy-btn" type="button">Copy</button>
        </div>
      </div>
      <div class="bubble-text"></div>
    </div>
  `;

  const textEl = bubble.querySelector('.bubble-text');
  textEl.innerHTML = renderRichText(formatted);
  textEl.classList.add('markdown-body');

  bubble.querySelector('.copy-btn').addEventListener('click', () => copyToClipboard(formatted));
  return bubble;
}

function createYoutubeBubble(videos, summary) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble';
  const combinedText = [summary, ...videos.map((video) => `${video.title} - ${video.channelTitle}`).filter(Boolean)].join('\n');

  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">YouTube search</span>
        <div class="bubble-actions">
          <button class="mini-btn copy-btn" type="button">Copy</button>
        </div>
      </div>
      <div class="bubble-text markdown-body">${renderRichText(summary)}</div>
      <div class="bubble-extra youtube-grid"></div>
    </div>
  `;

  const grid = bubble.querySelector('.youtube-grid');
  videos.forEach((video) => {
    const card = document.createElement('article');
    card.className = 'youtube-card';

    const thumbnail = document.createElement('img');
    thumbnail.className = 'youtube-thumb';
    thumbnail.src = video.thumbnail;
    thumbnail.alt = video.title;
    thumbnail.loading = 'lazy';

    const content = document.createElement('div');
    content.className = 'youtube-content';

    const title = document.createElement('h4');
    title.className = 'youtube-title';
    title.textContent = video.title;

    const channel = document.createElement('p');
    channel.className = 'youtube-channel';
    channel.textContent = video.channelTitle;

    const watch = document.createElement('a');
    watch.className = 'watch-btn';
    watch.href = video.watchUrl;
    watch.target = '_blank';
    watch.rel = 'noopener noreferrer';
    watch.textContent = 'Watch video';

    content.append(title, channel, watch);
    card.append(thumbnail, content);
    grid.appendChild(card);
  });

  bubble.querySelector('.copy-btn').addEventListener('click', () => copyToClipboard(combinedText));
  return bubble;
}

function createQuizBubble(quiz, summary) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble';
  const combinedText = [summary, ...quiz.flatMap((item, index) => [
    `Q${index + 1}. ${item.question}`,
    ...item.options.map((option, optionIndex) => `${String.fromCharCode(65 + optionIndex)}. ${option}`),
    `Answer: ${String.fromCharCode(65 + (item.answerIndex || 0))}`,
    item.explanation || ''
  ])].join('\n');

  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">Quiz</span>
        <div class="bubble-actions">
          <button class="mini-btn copy-btn" type="button">Copy</button>
        </div>
      </div>
      <div class="bubble-text markdown-body">${renderRichText(summary)}</div>
      <div class="bubble-extra quiz-grid"></div>
    </div>
  `;

  const grid = bubble.querySelector('.quiz-grid');
  quiz.forEach((item, index) => {
    const card = document.createElement('article');
    card.className = 'quiz-card';

    const body = document.createElement('div');
    body.className = 'quiz-card-body';

    const question = document.createElement('h4');
    question.className = 'quiz-question';
    question.textContent = `Q${index + 1}. ${item.question}`;

    const options = document.createElement('div');
    options.className = 'quiz-options';

    (item.options || []).forEach((option, optionIndex) => {
      const optionRow = document.createElement('div');
      optionRow.className = 'quiz-option';
      optionRow.textContent = `${String.fromCharCode(65 + optionIndex)}. ${option}`;
      options.appendChild(optionRow);
    });

    const answer = document.createElement('p');
    answer.className = 'quiz-answer';
    answer.innerHTML = `Answer: <strong>${String.fromCharCode(65 + (item.answerIndex || 0))}</strong>`;

    const explanation = document.createElement('p');
    explanation.className = 'quiz-explanation';
    explanation.textContent = item.explanation || 'Review the concept again for reinforcement.';

    body.append(question, options, answer, explanation);
    card.appendChild(body);
    grid.appendChild(card);
  });

  bubble.querySelector('.copy-btn').addEventListener('click', () => copyToClipboard(combinedText));
  return bubble;
}

function createPdfPreviewBubble(file, objectUrl) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble user-bubble pdf-user-bubble';
  const formattedSize = formatFileSize(file.size);

  bubble.innerHTML = `
    <div class="avatar user-avatar">PDF</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">PDF attached</span>
        <span class="bubble-time">Just now</span>
      </div>
      <div class="pdf-card">
        <div class="pdf-card-header">
          <div>
            <p class="pdf-file-name">${escapeHtml(file.name)}</p>
            <p class="pdf-file-meta">${escapeHtml(formattedSize)} • Uploading for analysis</p>
          </div>
          <a class="pdf-open-link" href="${objectUrl}" target="_blank" rel="noopener noreferrer">Open PDF</a>
        </div>
        <iframe class="pdf-frame" src="${objectUrl}" title="${escapeHtml(file.name)}" loading="lazy"></iframe>
      </div>
    </div>
  `;

  return bubble;
}

function createPdfAnalysisBubble(analysis, meta) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble pdf-analysis-bubble';
  const summary = analysis.summary || 'The PDF was analyzed successfully.';
  const keyPoints = Array.isArray(analysis.keyPoints) ? analysis.keyPoints : [];
  const importantTerms = Array.isArray(analysis.importantTerms) ? analysis.importantTerms : [];
  const studyQuestions = Array.isArray(analysis.studyQuestions) ? analysis.studyQuestions : [];
  const combinedText = [
    `Title: ${analysis.title || meta.fileName}`,
    `Summary: ${summary}`,
    `Key points: ${keyPoints.join('; ')}`,
    `Important terms: ${importantTerms.join('; ')}`,
    `Study questions: ${studyQuestions.join('; ')}`,
    `Study tip: ${analysis.studyTip || ''}`
  ].join('\n');

  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">PDF analysis</span>
        <div class="bubble-actions">
          <button class="mini-btn copy-btn" type="button">Copy</button>
        </div>
      </div>
      <div class="pdf-analysis-card">
        <p class="pdf-analysis-title">${escapeHtml(analysis.title || meta.fileName)}</p>
        <p class="pdf-analysis-meta">${escapeHtml(meta.fileName)}${meta.pageCount ? ` • ${meta.pageCount} page${meta.pageCount === 1 ? '' : 's'}` : ''}${meta.size ? ` • ${formatFileSize(meta.size)}` : ''}</p>
        <div class="pdf-analysis-summary markdown-body">${renderRichText(summary)}</div>
        <div class="pdf-analysis-grid">
          <section>
            <h4>Key points</h4>
            <ul>${keyPoints.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>No key points returned.</li>'}</ul>
          </section>
          <section>
            <h4>Important terms</h4>
            <ul>${importantTerms.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>No key terms returned.</li>'}</ul>
          </section>
          <section>
            <h4>Study questions</h4>
            <ul>${studyQuestions.map((item) => `<li>${escapeHtml(item)}</li>`).join('') || '<li>No study questions returned.</li>'}</ul>
          </section>
        </div>
        ${analysis.studyTip ? `<p class="pdf-study-tip"><strong>Study tip:</strong> ${escapeHtml(analysis.studyTip)}</p>` : ''}
      </div>
    </div>
  `;

  bubble.querySelector('.copy-btn').addEventListener('click', () => copyToClipboard(combinedText));
  return bubble;
}

function renderRichText(text) {
  const source = String(text || '').replace(/\r\n/g, '\n').trim();
  if (!source) {
    return '<p></p>';
  }

  const lines = source.split('\n');
  const blocks = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trimEnd();

    if (!line.trim()) {
      index += 1;
      continue;
    }

    if (/^```/.test(line.trim())) {
      const codeLines = [];
      index += 1;
      while (index < lines.length && !/^```/.test(lines[index].trim())) {
        codeLines.push(lines[index]);
        index += 1;
      }
      index += 1;
      blocks.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    const headingMatch = line.match(/^(#{1,3})\s+(.*)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length + 1);
      blocks.push(`<h${level}>${formatInlineMarkdown(headingMatch[2].trim())}</h${level}>`);
      index += 1;
      continue;
    }

    const bulletMatch = line.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
    if (bulletMatch) {
      const ordered = /^\s*\d+[.)]\s+/.test(line);
      const items = [];

      while (index < lines.length) {
        const current = lines[index].trimEnd();
        const currentMatch = current.match(/^\s*([-*•]|\d+[.)])\s+(.*)$/);
        if (!currentMatch || (/^\s*\d+[.)]\s+/.test(current) !== ordered)) {
          break;
        }

        items.push(`<li>${formatInlineMarkdown(currentMatch[2].trim())}</li>`);
        index += 1;
      }

      blocks.push(`<${ordered ? 'ol' : 'ul'}>${items.join('')}</${ordered ? 'ol' : 'ul'}>`);
      continue;
    }

    const paragraphLines = [line.trim()];
    index += 1;

    while (index < lines.length) {
      const nextLine = lines[index].trimEnd();
      if (!nextLine.trim()) {
        break;
      }

      if (/^(#{1,3})\s+/.test(nextLine.trim()) || /^\s*([-*•]|\d+[.)])\s+/.test(nextLine)) {
        break;
      }

      paragraphLines.push(nextLine.trim());
      index += 1;
    }

    blocks.push(`<p>${formatInlineMarkdown(paragraphLines.join(' '))}</p>`);
  }

  return blocks.join('');
}

function formatInlineMarkdown(text) {
  const escaped = escapeHtml(String(text || ''));
  return escaped
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/_([^_\n]+)_/g, '<em>$1</em>');
}

function renderErrorBubble(exchange, message) {
  const bubble = document.createElement('div');
  bubble.className = 'bubble assistant-bubble';
  bubble.innerHTML = `
    <div class="avatar assistant-avatar">AI</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">Error</span>
      </div>
      <div class="bubble-text"></div>
    </div>
  `;
  bubble.querySelector('.bubble-text').textContent = message;
  exchange.appendChild(bubble);
}

function createExchangeNode(entry) {
  const exchange = document.createElement('article');
  exchange.className = 'exchange';
  exchange.dataset.entryId = entry.id;

  const userBubble = document.createElement('div');
  userBubble.className = 'bubble user-bubble';
  userBubble.innerHTML = `
    <div class="avatar user-avatar">U</div>
    <div class="bubble-body">
      <div class="bubble-meta">
        <span class="bubble-role">You</span>
        <span class="bubble-time"></span>
      </div>
      <div class="bubble-text"></div>
    </div>
  `;
  userBubble.querySelector('.bubble-text').textContent = entry.message || '';
  userBubble.querySelector('.bubble-time').textContent = formatTime(entry.timestamp);

  exchange.appendChild(userBubble);

  if (entry.type === 'youtube' && entry.data?.videos) {
    exchange.appendChild(createYoutubeBubble(entry.data.videos, entry.response || 'YouTube search results'));
  } else if (entry.type === 'quiz' && entry.data?.quiz) {
    exchange.appendChild(createQuizBubble(entry.data.quiz, entry.response || 'Quiz generated'));
  } else if (entry.type === 'pdf' && entry.data?.analysis) {
    exchange.appendChild(createPdfAnalysisBubble(entry.data.analysis, {
      fileName: entry.data.fileName || entry.message || 'Uploaded PDF',
      pageCount: entry.data.pageCount,
      size: entry.data.size
    }));
  } else {
    exchange.appendChild(createTextResponseBubble(entry.type, entry.response || ''));
  }

  return exchange;
}

function scrollToEntry(entryId) {
  const target = document.querySelector(`[data-entry-id="${CSS.escape(entryId)}"]`);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function scrollConversationToBottom() {
  elements.conversation.scrollTop = elements.conversation.scrollHeight;
}

function autoResizeTextarea() {
  const textarea = elements.messageInput;
  textarea.style.height = 'auto';
  textarea.style.height = `${Math.min(textarea.scrollHeight, 180)}px`;
}

function setStatus(message) {
  elements.statusPill.textContent = message;
}

function setLoading(isLoading, label = 'Thinking') {
  state.isLoading = isLoading;
  elements.loadingOverlay.hidden = !isLoading;
  elements.sendBtn.classList.toggle('is-loading', isLoading);
  elements.sendBtn.disabled = isLoading;
  elements.micBtn.disabled = isLoading || !state.recognition;
  elements.newChatBtn.disabled = isLoading;
  elements.clearHistoryBtn.disabled = isLoading;
  elements.statusPill.textContent = isLoading ? label : 'Ready';
}

function getStatusForIntent(type) {
  if (type === 'quiz') {
    return 'Quiz ready';
  }
  if (type === 'notes') {
    return 'Notes generated';
  }
  if (type === 'youtube') {
    return 'Videos found';
  }
  return 'AI reply ready';
}

function getEntryLabel(type) {
  if (type === 'youtube') {
    return 'YouTube search';
  }
  if (type === 'notes') {
    return 'Notes';
  }
  if (type === 'quiz') {
    return 'Quiz';
  }
  if (type === 'pdf') {
    return 'PDF analysis';
  }
  return 'StudyMate AI';
}

function speakIfEnabled(data, type) {
  if (!state.voiceReply || !window.speechSynthesis) {
    return;
  }

  let textToSpeak = '';
  if (type === 'chat') {
    textToSpeak = data.reply || data.summary || '';
  } else if (type === 'notes') {
    textToSpeak = data.notes || data.summary || '';
  } else if (type === 'quiz') {
    textToSpeak = data.summary || '';
  } else if (type === 'youtube') {
    textToSpeak = data.summary || '';
  } else if (type === 'pdf') {
    textToSpeak = data.summary || data.analysis?.summary || '';
  }

  if (!textToSpeak) {
    return;
  }

  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(textToSpeak);
  utterance.rate = 1;
  utterance.pitch = 1;
  window.speechSynthesis.speak(utterance);
}

async function copyToClipboard(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied', 'Response copied to clipboard.', 'success');
  } catch {
    showToast('Copy failed', 'Your browser blocked clipboard access.', 'error');
  }
}

function truncateText(text, maxLength = 72) {
  const value = String(text || '').replace(/\s+/g, ' ').trim();
  if (value.length <= maxLength) {
    return value;
  }
  return `${value.slice(0, maxLength - 1)}…`;
}

function formatTime(timestamp) {
  if (!timestamp) {
    return '';
  }

  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit'
    }).format(new Date(timestamp));
  } catch {
    return timestamp;
  }
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / (1024 ** index);
  return `${value.toFixed(value >= 10 || index === 0 ? 0 : 1)} ${units[index]}`;
}

function revokeActivePdfUrl() {
  revokeAllPdfObjectUrls();
}

function revokeAllPdfObjectUrls() {
  state.pdfObjectUrls.forEach((objectUrl) => URL.revokeObjectURL(objectUrl));
  state.pdfObjectUrls = [];
}

function showToast(title, message, tone = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${tone}`;
  toast.innerHTML = `
    <p class="toast-title">${escapeHtml(title)}</p>
    <p class="toast-message">${escapeHtml(message)}</p>
  `;

  elements.toastStack.appendChild(toast);
  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(8px)';
    toast.style.transition = 'opacity 200ms ease, transform 200ms ease';
  }, 3000);

  window.setTimeout(() => toast.remove(), 3300);
}
