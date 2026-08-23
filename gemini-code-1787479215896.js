const BASE = '';

export async function fetchTrends() {
  const res = await fetch(`${BASE}/api/trends`);
  return res.json();
}

export async function refreshTrends() {
  const res = await fetch(`${BASE}/api/trends/refresh`, { method: 'POST' });
  return res.json();
}

export async function retrieveRAG(query, trendId) {
  const res = await fetch(`${BASE}/api/rag/retrieve`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, trendId })
  });
  return res.json();
}

export async function generateContent(params) {
  const res = await fetch(`${BASE}/api/content/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  return res.json();
}

export async function publishPost(contentId, platform, content, metadata) {
  const res = await fetch(`${BASE}/api/publishing/post`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contentId, platform, content, metadata })
  });
  return res.json();
}

export async function fetchPublishHistory() {
  const res = await fetch(`${BASE}/api/publishing/history`);
  return res.json();
}

export async function triggerPipelineNow(scheduleId) {
  const res = await fetch(`${BASE}/api/automation/run`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scheduleId })
  });
  return res.json();
}