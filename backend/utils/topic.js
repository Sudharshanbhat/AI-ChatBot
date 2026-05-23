function extractTopic(input) {
  const text = String(input || '').trim();
  if (!text) {
    return '';
  }

  return text
    .replace(/^(generate|create|make|write|show|give me|explain|summarize|summary|notes on|notes about|quiz on|quiz about|youtube|video|videos|best video for|best videos for|search for|find)\b[:\-]?\s*/i, '')
    .replace(/^(on|about|for)\b\s*/i, '')
    .trim() || text;
}

module.exports = {
  extractTopic
};
