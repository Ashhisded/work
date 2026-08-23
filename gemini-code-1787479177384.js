import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

import * as db from './backend/db.js';
import * as ingestion from './backend/ingestion.js';
import * as rag from './backend/ragEngine.js';
import * as generator from './backend/generator.js';
import * as validator from './backend/validator.js';
import * as scheduler from './backend/scheduler.js';
import * as publisher from './backend/publisher.js';

dotenv.config();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize DB, Vector Store & Server-side Cron
await db.initDB();
await ingestion.syncTrends(false);
scheduler.initScheduler();

/* ---------------- API ROUTES ---------------- */

// 1. Ingestion & Trends
app.get('/api/trends', async (req, res) => {
  try {
    const trends = await db.getTrends();
    const meta = await db.getMeta();
    res.json({ success: true, trends, meta });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/trends/refresh', async (req, res) => {
  try {
    const refreshed = await ingestion.syncTrends(true);
    res.json({ success: true, count: refreshed.length, trends: refreshed });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 2. RAG Semantic Search
app.post('/api/rag/retrieve', async (req, res) => {
  try {
    const { query, trendId, limit = 5 } = req.body;
    const results = await rag.retrieveContext(query, trendId, limit);
    res.json({ success: true, results });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 3. AI Generation
app.post('/api/content/generate', async (req, res) => {
  try {
    const { trendId, topic, platform, tone, audience, length, language, format } = req.body;
    
    // RAG step: Retrieve relevant grounded chunks
    const ragContext = await rag.retrieveContext(topic || '', trendId, 6);
    
    if (!ragContext || ragContext.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No verified source documents available for grounding.'
      });
    }

    const generated = await generator.generateContent({
      topic,
      platform,
      tone,
      audience,
      length,
      language,
      format,
      ragContext
    });

    const validation = validator.validateContent(generated.text, {
      platform,
      sources: ragContext
    });

    const record = await db.saveGeneratedContent({
      trendId,
      topic,
      platform,
      tone,
      content: generated.text,
      citations: ragContext.map(c => ({ title: c.title, source: c.source, url: c.url, score: c.score })),
      status: validation.isValid ? 'READY' : 'VALIDATION_FAILED',
      validationErrors: validation.errors
    });

    res.json({
      success: true,
      content: generated.text,
      citations: ragContext,
      validation,
      id: record.id
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Content Validation
app.post('/api/content/validate', (req, res) => {
  const { content, platform, sources } = req.body;
  const result = validator.validateContent(content, { platform, sources });
  res.json({ success: true, validation: result });
});

// 5. Schedules & Automation
app.get('/api/schedules', async (req, res) => {
  try {
    const schedules = await db.getSchedules();
    const nextRun = scheduler.getNextRunInfo();
    res.json({ success: true, schedules, nextRun });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/schedules', async (req, res) => {
  try {
    const schedule = await db.saveSchedule(req.body);
    scheduler.reloadSchedules();
    res.json({ success: true, schedule });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/automation/run', async (req, res) => {
  try {
    const runResult = await scheduler.runAutomationPipelineNow(req.body.scheduleId);
    res.json({ success: true, result: runResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 6. Direct Publishing
app.post('/api/publishing/post', async (req, res) => {
  try {
    const { contentId, platform, content, metadata } = req.body;
    const publishResult = await publisher.publishPost(platform, content, metadata);
    
    await db.savePublishLog({
      contentId,
      platform,
      content,
      status: publishResult.status,
      externalId: publishResult.id || null,
      mode: publishResult.mode,
      message: publishResult.message,
      publishedAt: new Date().toISOString()
    });

    res.json({ success: true, result: publishResult });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/publishing/history', async (req, res) => {
  try {
    const history = await db.getPublishLogs();
    res.json({ success: true, history });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 7. Integration Status & Testing (Masks Secrets)
app.get('/api/integrations/status', (req, res) => {
  res.json({
    newsApi: { configured: !!process.env.NEWS_API_KEY, label: 'NewsAPI' },
    gnews: { configured: !!process.env.GNEWS_API_KEY, label: 'GNews API' },
    gemini: { configured: !!process.env.GEMINI_API_KEY, label: 'Google Gemini' },
    openai: { configured: !!process.env.OPENAI_API_KEY, label: 'OpenAI GPT-4' },
    reddit: { configured: !!(process.env.REDDIT_CLIENT_ID && process.env.REDDIT_CLIENT_SECRET), label: 'Reddit API' },
    twitter: { configured: !!(process.env.TWITTER_API_KEY && process.env.TWITTER_ACCESS_TOKEN), label: 'X / Twitter' },
    linkedin: { configured: !!process.env.LINKEDIN_ACCESS_TOKEN, label: 'LinkedIn' }
  });
});

app.listen(PORT, () => {
  console.log(`TrendPulse Server running at http://localhost:${PORT}`);
});