const { GoogleGenAI } = require('@google/genai');
const OpenAI = require('openai');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

const openai = OPENAI_API_KEY ? new OpenAI({ apiKey: OPENAI_API_KEY }) : null;
const gemini = GEMINI_API_KEY ? new GoogleGenAI({ apiKey: GEMINI_API_KEY }) : null;

function wrapProviderError(providerName, error) {
  const statusCode = error?.status || error?.statusCode || (error?.message?.includes('quota') ? 429 : 500);
  const wrapped = new Error(
    error?.message
      ? `${providerName} API request failed (${statusCode}): ${error.message}`
      : `${providerName} API request failed.`
  );
  wrapped.statusCode = statusCode;
  return wrapped;
}

async function callOpenAI({ prompt, systemInstruction = '', temperature = 0.7, responseMimeType }) {
  if (!OPENAI_API_KEY || !openai) {
    const error = new Error('OPENAI_API_KEY is not configured. Add it to your .env file to enable OpenAI responses.');
    error.statusCode = 503;
    throw error;
  }

  try {
    const response = await openai.chat.completions.create({
      model: OPENAI_MODEL,
      messages: [
        ...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []),
        { role: 'user', content: prompt }
      ],
      temperature,
      response_format: responseMimeType === 'application/json' ? { type: 'json_object' } : undefined
    });

    return response?.choices?.[0]?.message?.content?.trim() || '';
  } catch (error) {
    throw wrapProviderError('OpenAI', error);
  }
}

async function callGemini({ prompt, systemInstruction = '', temperature = 0.7, responseMimeType }) {
  if (!GEMINI_API_KEY || !gemini) {
    const error = new Error('GEMINI_API_KEY is not configured. Add it to your .env file to enable Gemini responses.');
    error.statusCode = 503;
    throw error;
  }

  try {
    const response = await gemini.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        temperature,
        responseMimeType,
        systemInstruction: systemInstruction || undefined
      }
    });

    const text = typeof response.text === 'string' ? response.text.trim() : '';
    if (text) {
      return text;
    }

    const parts = response?.candidates?.[0]?.content?.parts || [];
    return parts.map((part) => part.text || '').join('').trim();
  } catch (error) {
    throw wrapProviderError('Gemini', error);
  }
}

async function callStudyModel({ prompt, systemInstruction = '', temperature = 0.7, responseMimeType }) {
  if (openai) {
    try {
      return await callOpenAI({ prompt, systemInstruction, temperature, responseMimeType });
    } catch (error) {
      if (gemini) {
        return callGemini({ prompt, systemInstruction, temperature, responseMimeType });
      }

      throw error;
    }
  }

  return callGemini({ prompt, systemInstruction, temperature, responseMimeType });
}

function fallbackChatResponse(message) {
  return [
    `I could not reach the AI provider, but here is a study-friendly response for: "${message}"`,
    '',
    'Try this structure:',
    '- Start with the definition.',
    '- Add one clear example.',
    '- Mention related concepts.',
    '- End with a short revision summary.'
  ].join('\n');
}

function fallbackNotes(topic) {
  return [
    `Short notes on ${topic}:`,
    '- Definition and purpose',
    '- Core concepts',
    '- Important keywords',
    '- One practical example',
    '- Common exam points'
  ].join('\n');
}

function fallbackQuiz(topic) {
  const baseOptions = [
    'Option A',
    'Option B',
    'Option C',
    'Option D'
  ];

  return Array.from({ length: 5 }, (_item, index) => ({
    question: `Sample ${index + 1} question about ${topic}?`,
    options: baseOptions,
    answerIndex: 1,
    explanation: `This is a fallback question for ${topic}. Configure an AI key to generate richer quizzes.`
  }));
}

function normalizeQuizItems(rawQuiz, topic) {
  const source = Array.isArray(rawQuiz)
    ? rawQuiz
    : rawQuiz?.quiz || rawQuiz?.questions || [];

  if (!source.length) {
    return fallbackQuiz(topic);
  }

  return source.slice(0, 5).map((item, index) => {
    const options = Array.isArray(item.options) ? item.options.slice(0, 4) : [];
    while (options.length < 4) {
      options.push(`Option ${String.fromCharCode(65 + options.length)}`);
    }

    const answerIndex = Number.isInteger(item.answerIndex)
      ? item.answerIndex
      : Math.max(0, ['a', 'b', 'c', 'd'].indexOf(String(item.answer || '').toLowerCase()));

    return {
      question: item.question || `Question ${index + 1} about ${topic}`,
      options,
      answerIndex: answerIndex >= 0 ? answerIndex : 0,
      explanation: item.explanation || 'Review the related concept and compare the options carefully.'
    };
  });
}

async function generateChatResponse(message) {
  const prompt = [
    'You are StudyMate AI, a concise and friendly student assistant.',
    'Answer with simple, educational language.',
    'When useful, include bullet points, formulas, or examples.',
    '',
    `Student question: ${message}`
  ].join('\n');

  const response = await callStudyModel({
    prompt,
    temperature: 0.6
  });

  return response || fallbackChatResponse(message);
}

async function generateNotes(topic) {
  const prompt = [
    'Create short study notes for a student.',
    'Return the answer as clear bullet points with a small heading.',
    'Keep it concise and useful for revision.',
    '',
    `Topic: ${topic}`
  ].join('\n');

  const response = await callStudyModel({
    prompt,
    temperature: 0.4
  });

  return response || fallbackNotes(topic);
}

async function generateQuiz(topic) {
  const prompt = [
    'Create exactly 5 multiple-choice questions for a student.',
    'Return only valid JSON and no markdown.',
    'Use this shape: [{"question":"...","options":["A","B","C","D"],"answerIndex":0,"explanation":"..."}]',
    'Make the questions educational and fair.',
    '',
    `Topic: ${topic}`
  ].join('\n');

  const response = await callStudyModel({
    prompt,
    temperature: 0.2,
    responseMimeType: 'application/json'
  });

  if (!response) {
    return fallbackQuiz(topic);
  }

  try {
    const parsed = JSON.parse(response);
    return normalizeQuizItems(parsed, topic);
  } catch {
    const jsonStart = response.indexOf('[');
    const jsonEnd = response.lastIndexOf(']');

    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      try {
        const parsed = JSON.parse(response.slice(jsonStart, jsonEnd + 1));
        return normalizeQuizItems(parsed, topic);
      } catch {
        return fallbackQuiz(topic);
      }
    }

    return fallbackQuiz(topic);
  }
}

function normalizePdfAnalysis(rawAnalysis, fileName, pageCount) {
  const analysis = rawAnalysis && typeof rawAnalysis === 'object' ? rawAnalysis : {};

  return {
    title: analysis.title || fileName.replace(/\.pdf$/i, '') || 'PDF Analysis',
    summary: analysis.summary || 'No summary was returned by the AI provider.',
    keyPoints: Array.isArray(analysis.keyPoints) ? analysis.keyPoints.slice(0, 10) : [],
    importantTerms: Array.isArray(analysis.importantTerms) ? analysis.importantTerms.slice(0, 10) : [],
    studyQuestions: Array.isArray(analysis.studyQuestions) ? analysis.studyQuestions.slice(0, 5) : [],
    studyTip: analysis.studyTip || '',
    pageCount,
    fileName
  };
}

async function generatePdfAnalysis({ fileName, pageCount, text }) {
  const prompt = [
    'You are StudyMate AI, a student helper.',
    'Analyze the attached PDF text for study purposes.',
    'Return valid JSON only with this shape:',
    '{"title":"...","summary":"...","keyPoints":["..."],"importantTerms":["..."],"studyQuestions":["..."],"studyTip":"..."}',
    'Keep the output concise, useful, and student-friendly.',
    '',
    `PDF file name: ${fileName}`,
    `Page count: ${pageCount}`,
    '',
    'Extracted PDF text:',
    text
  ].join('\n');

  const response = await callStudyModel({
    prompt,
    temperature: 0.25,
    responseMimeType: 'application/json'
  });

  if (!response) {
    const error = new Error('The AI provider returned an empty response for the PDF analysis request.');
    error.statusCode = 502;
    throw error;
  }

  try {
    return normalizePdfAnalysis(JSON.parse(response), fileName, pageCount);
  } catch {
    const jsonStart = response.indexOf('{');
    const jsonEnd = response.lastIndexOf('}');

    if (jsonStart !== -1 && jsonEnd !== -1 && jsonEnd > jsonStart) {
      try {
        return normalizePdfAnalysis(JSON.parse(response.slice(jsonStart, jsonEnd + 1)), fileName, pageCount);
      } catch {
        const error = new Error('The AI provider returned an invalid JSON analysis for the PDF.');
        error.statusCode = 502;
        throw error;
      }
    }

    const error = new Error('The AI provider returned an invalid JSON analysis for the PDF.');
    error.statusCode = 502;
    throw error;
  }
}

module.exports = {
  generateChatResponse,
  generatePdfAnalysis,
  generateNotes,
  generateQuiz
};