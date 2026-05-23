const { PDFParse } = require('pdf-parse');
const { generatePdfAnalysis } = require('./geminiService');

const MAX_EXCERPT_LENGTH = 12000;

async function parsePdfBuffer(buffer) {
  const parser = new PDFParse({ data: buffer });

  try {
    const parsed = await parser.getText();
    const text = String(parsed.text || '').replace(/\s+/g, ' ').trim();
    return {
      text,
      pageCount: parsed.pages || parsed.total || 0
    };
  } finally {
    await parser.destroy();
  }
}

async function analyzePdfUpload({ buffer, fileName }) {
  const parsed = await parsePdfBuffer(buffer);
  const excerpt = parsed.text.slice(0, MAX_EXCERPT_LENGTH);

  if (!excerpt) {
    const error = new Error('The uploaded PDF did not contain readable text.');
    error.statusCode = 400;
    throw error;
  }

  const analysis = await generatePdfAnalysis({
    fileName,
    pageCount: parsed.pageCount,
    text: excerpt
  });

  return {
    pageCount: parsed.pageCount,
    textLength: parsed.text.length,
    analysis
  };
}

module.exports = {
  analyzePdfUpload
};
