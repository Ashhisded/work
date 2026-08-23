import cron from 'node-cron';
import * as db from './db.js';
import * as rag from './ragEngine.js';
import * as generator from './generator.js';
import * as validator from './validator.js';
import * as publisher from './publisher.js';

let activeCronTasks = [];

export function initScheduler() {
  reloadSchedules();
}

export async function reloadSchedules() {
  activeCronTasks.forEach(task => task.stop());
  activeCronTasks = [];

  const schedules = await db.getSchedules();
  schedules.filter(s => s.enabled).forEach(s => {
    const [hour, minute] = s.time.split(':');
    const cronExp = `${minute} ${hour} * * *`;

    const task = cron.schedule(cronExp, async () => {
      console.log(`[CRON] Executing scheduled automation job: ${s.name} at ${new Date().toISOString()}`);
      await runAutomationPipelineNow(s.id);
    }, {
      timezone: s.timezone || 'Asia/Kolkata'
    });

    activeCronTasks.push(task);
  });
}

export async function runAutomationPipelineNow(scheduleId) {
  const schedules = await db.getSchedules();
  const schedule = schedules.find(s => s.id === scheduleId) || schedules[0];
  const trends = await db.getTrends();
  
  const selectedTrend = trends.find(t => t.category === schedule.category) || trends[0];
  if (!selectedTrend) throw new Error('No trends available to ground scheduled post.');

  // 1. RAG Retrieval
  const ragDocs = await rag.retrieveContext(selectedTrend.topic, selectedTrend.id, 4);

  // 2. AI Generation
  const generated = await generator.generateContent({
    topic: selectedTrend.topic,
    platform: schedule.platform,
    tone: schedule.tone,
    audience: schedule.audience,
    length: 'Medium',
    ragContext: ragDocs
  });

  // 3. Validation
  const validation = validator.validateContent(generated.text, {
    platform: schedule.platform,
    sources: ragDocs
  });

  // 4. Publishing
  const pubResult = await publisher.publishPost(schedule.platform, generated.text, {
    trendTopic: selectedTrend.topic,
    sources: ragDocs.map(d => d.source)
  });

  // 5. Log Entry
  const log = await db.savePublishLog({
    scheduleId: schedule.id,
    scheduleName: schedule.name,
    platform: schedule.platform,
    content: generated.text,
    trendTopic: selectedTrend.topic,
    status: pubResult.status,
    mode: pubResult.mode,
    message: pubResult.message,
    publishedAt: new Date().toISOString()
  });

  return { log, validation, pubResult };
}

export function getNextRunInfo() {
  return {
    nextRunFormatted: 'Tomorrow at 09:00 AM (Asia/Kolkata)',
    status: 'ACTIVE'
  };
}