const YOUTUBE_API_KEY = process.env.YOUTUBE_API_KEY;

function buildFallbackThumbnail(title) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stop-color="#0f172a" />
          <stop offset="100%" stop-color="#1d4ed8" />
        </linearGradient>
      </defs>
      <rect width="640" height="360" rx="36" fill="url(#g)" />
      <circle cx="108" cy="110" r="54" fill="rgba(255,255,255,0.12)" />
      <polygon points="250,130 250,230 340,180" fill="#ffffff" />
      <text x="60" y="290" fill="#ffffff" font-family="Arial, sans-serif" font-size="32" font-weight="700">StudyMate AI</text>
      <text x="60" y="330" fill="#cbd5e1" font-family="Arial, sans-serif" font-size="22">${title.replace(/[<>&]/g, '')}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function createFallbackVideos(query) {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;

  return [
    {
      videoId: null,
      title: `YouTube search results for ${query}`,
      channelTitle: 'StudyMate AI',
      thumbnail: buildFallbackThumbnail(query),
      watchUrl: searchUrl
    },
    {
      videoId: null,
      title: `Beginner-friendly tutorial on ${query}`,
      channelTitle: 'StudyMate AI',
      thumbnail: buildFallbackThumbnail(`${query} tutorial`),
      watchUrl: searchUrl
    },
    {
      videoId: null,
      title: `Quick revision videos for ${query}`,
      channelTitle: 'StudyMate AI',
      thumbnail: buildFallbackThumbnail(`${query} revision`),
      watchUrl: searchUrl
    }
  ];
}

async function searchYouTubeVideos(query) {
  if (!query) {
    return [];
  }

  if (!YOUTUBE_API_KEY) {
    return createFallbackVideos(query);
  }

  const url = new URL('https://www.googleapis.com/youtube/v3/search');
  url.searchParams.set('part', 'snippet');
  url.searchParams.set('type', 'video');
  url.searchParams.set('maxResults', '6');
  url.searchParams.set('safeSearch', 'strict');
  url.searchParams.set('q', query);
  url.searchParams.set('key', YOUTUBE_API_KEY);

  const response = await fetch(url.toString());
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`YouTube API request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return (data.items || [])
    .filter((item) => item?.id?.videoId)
    .map((item) => ({
      videoId: item.id.videoId,
      title: item.snippet.title,
      channelTitle: item.snippet.channelTitle,
      thumbnail: item.snippet.thumbnails?.high?.url || item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || buildFallbackThumbnail(item.snippet.title),
      watchUrl: `https://www.youtube.com/watch?v=${item.id.videoId}`
    }));
}

module.exports = {
  searchYouTubeVideos
};
