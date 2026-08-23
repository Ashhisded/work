import * as db from './db.js';
import * as rag from './ragEngine.js';

export async function syncTrends(forceLive = false) {
  let rawArticles = [];

  // 1. NewsAPI Ingestion
  if (process.env.NEWS_API_KEY) {
    try {
      const res = await fetch(`https://newsapi.org/v2/top-headlines?language=en&pageSize=20&apiKey=${process.env.NEWS_API_KEY}`);
      const data = await res.json();
      if (data.articles) {
        rawArticles.push(...data.articles.map(a => ({
          title: a.title,
          summary: a.description || a.title,
          source: a.source?.name || 'NewsAPI',
          url: a.url,
          publishedAt: a.publishedAt,
          category: 'Technology'
        })));
      }
    } catch (e) {
      console.warn('NewsAPI fetch error:', e.message);
    }
  }

  // 2. GNews Ingestion
  if (process.env.GNEWS_API_KEY) {
    try {
      const res = await fetch(`https://gnews.io/api/v4/top-headlines?category=technology&lang=en&apikey=${process.env.GNEWS_API_KEY}`);
      const data = await res.json();
      if (data.articles) {
        rawArticles.push(...data.articles.map(a => ({
          title: a.title,
          summary: a.description || a.title,
          source: a.source?.name || 'GNews',
          url: a.url,
          publishedAt: a.publishedAt,
          category: 'Technology'
        })));
      }
    } catch (e) {
      console.warn('GNews fetch error:', e.message);
    }
  }

  // 3. Fallback to rich curated trend corpus if no keys configured
  if (rawArticles.length === 0) {
    rawArticles = getCuratedSampleCorpus();
  }

  // Deduplicate and Normalize
  const normalizedDocs = [];
  const trendMap = new Map();
  const seenUrls = new Set();

  rawArticles.forEach((item, index) => {
    if (!item.url || seenUrls.has(item.url)) return;
    seenUrls.add(item.url);

    const docId = `doc_${index + 1}`;
    const topicKey = extractTopic(item.title);
    
    if (!trendMap.has(topicKey)) {
      trendMap.set(topicKey, {
        id: `trend_${trendMap.size + 1}`,
        topic: topicKey,
        category: item.category || 'Technology',
        trendScore: Math.floor(75 + Math.random() * 20),
        status: 'rising',
        confidence: 'high',
        summary: item.summary,
        whyTrending: `Elevated coverage across ${item.source} and syndicated technology feeds.`,
        sourcesCount: 0,
        publishedAt: item.publishedAt || new Date().toISOString(),
        lastUpdated: new Date().toISOString()
      });
    }

    const parentTrend = trendMap.get(topicKey);
    parentTrend.sourcesCount++;

    normalizedDocs.push({
      id: docId,
      trendIds: [parentTrend.id],
      source: normalizeSourceKey(item.source),
      platform: 'news',
      title: item.title,
      url: item.url,
      snippet: item.summary,
      content: `${item.title}. ${item.summary}`,
      author: item.source,
      publishedAt: item.publishedAt || new Date().toISOString(),
      collectedAt: new Date().toISOString()
    });
  });

  const trends = Array.from(trendMap.values());
  await db.saveTrendsAndDocs(trends, normalizedDocs);
  
  // Re-index RAG vector embeddings
  await rag.indexDocuments(normalizedDocs);

  return trends;
}

function extractTopic(title) {
  if (/agent|copilot|autonomous/i.test(title)) return 'Autonomous AI Agents';
  if (/electric vehicle|ev|battery|tesla/i.test(title)) return 'EV Infrastructure & Battery Tech';
  if (/security|zero trust|cyber|ransomware/i.test(title)) return 'Zero-Trust Cybersecurity';
  if (/space|satellite|orbit|launch/i.test(title)) return 'Commercial Space & Satellites';
  if (/chip|semiconductor|nvidia|tsmc/i.test(title)) return 'Semiconductor Manufacturing';
  return title.split(' ').slice(0, 4).join(' ');
}

function normalizeSourceKey(src) {
  const s = String(src).toLowerCase();
  if (s.includes('reddit')) return 'reddit';
  if (s.includes('twitter') || s.includes('x.com')) return 'twitter';
  if (s.includes('linkedin')) return 'linkedin';
  return 'bbc';
}

function getCuratedSampleCorpus() {
  return [
    {
      title: "Enterprises Deploy Multi-Tool AI Agents for Complex Workflow Automation",
      summary: "Organizations report productivity gains deploying multi-step autonomous AI agents with human-in-the-loop audit gates.",
      source: "BBC Tech",
      url: "https://news.trendpulse.io/ai-agents-enterprise-2026",
      publishedAt: new Date().toISOString(),
      category: "Technology"
    },
    {
      title: "Solid-State Battery Fast Charging Pilots Reach Commercial Test Fleets",
      summary: "Automakers and battery suppliers demonstrate high density energy storage capable of 12-minute 80% charging.",
      source: "TechPulse News",
      url: "https://news.trendpulse.io/ev-battery-charging-2026",
      publishedAt: new Date().toISOString(),
      category: "Technology"
    },
    {
      title: "Zero Trust Architecture Becomes Mandatory for Cloud Security Frameworks",
      summary: "Security CISOs accelerate transition away from legacy perimeter VPNs toward continuous identity verification.",
      source: "Cyber Briefing",
      url: "https://news.trendpulse.io/zero-trust-identity-2026",
      publishedAt: new Date().toISOString(),
      category: "Technology"
    }
  ];
}