import * as db from './db.js';

let vectorIndex = [];

// Cosine similarity computation
function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

// Lightweight, deterministic term frequency embedding vector for fast in-memory execution
function createEmbeddingVector(text) {
  const words = text.toLowerCase().replace(/[^a-z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  const vocab = ['ai', 'agent', 'security', 'ev', 'battery', 'model', 'cloud', 'chip', 'market', 'scale', 'data', 'software', 'growth', 'automation', 'enterprise', 'cyber', 'network', 'satellite', 'energy'];
  const vec = new Array(vocab.length).fill(0);
  
  words.forEach(w => {
    const idx = vocab.indexOf(w);
    if (idx !== -1) vec[idx] += 1;
  });
  
  // Normalize vector
  const mag = Math.sqrt(vec.reduce((sum, val) => sum + val * val, 0));
  return mag === 0 ? vec : vec.map(v => v / mag);
}

export async function indexDocuments(documents) {
  vectorIndex = documents.map(doc => ({
    id: doc.id,
    trendIds: doc.trendIds || [],
    title: doc.title,
    snippet: doc.snippet,
    content: doc.content,
    source: doc.source,
    url: doc.url,
    publishedAt: doc.publishedAt,
    vector: createEmbeddingVector(`${doc.title} ${doc.content}`)
  }));
  return vectorIndex.length;
}

export async function retrieveContext(query, trendId = null, limit = 4) {
  if (vectorIndex.length === 0) {
    const docs = await db.getDocuments();
    await indexDocuments(docs);
  }

  const queryVec = createEmbeddingVector(query || '');
  
  const scored = vectorIndex
    .filter(doc => !trendId || doc.trendIds.includes(trendId))
    .map(doc => {
      let score = cosineSimilarity(queryVec, doc.vector);
      // Boost if query tokens match in title/content directly
      if (query && (doc.title.toLowerCase().includes(query.toLowerCase()) || doc.snippet.toLowerCase().includes(query.toLowerCase()))) {
        score = Math.max(score, 0.82);
      }
      return { ...doc, score: Number(score.toFixed(3)) };
    });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}