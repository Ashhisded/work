import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_FILE = path.join(__dirname, '../data_store.json');

const INITIAL_STATE = {
  meta: {
    lastRefresh: new Date().toISOString(),
    timezone: 'Asia/Kolkata'
  },
  trends: [],
  documents: [],
  generatedContent: [],
  schedules: [
    {
      id: 'default_daily',
      name: 'Morning Tech Pulse',
      enabled: true,
      time: '09:00',
      timezone: 'Asia/Kolkata',
      category: 'Technology',
      platform: 'twitter',
      tone: 'Informative & Crisp',
      audience: 'Tech Professionals',
      postsCount: 1
    }
  ],
  publishLogs: []
};

async function readDB() {
  try {
    const raw = await fs.readFile(DB_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    await fs.writeFile(DB_FILE, JSON.stringify(INITIAL_STATE, null, 2));
    return INITIAL_STATE;
  }
}

async function writeDB(data) {
  await fs.writeFile(DB_FILE, JSON.stringify(data, null, 2));
}

export async function initDB() {
  await readDB();
}

export async function getTrends() {
  const db = await readDB();
  return db.trends;
}

export async function getDocuments() {
  const db = await readDB();
  return db.documents;
}

export async function getMeta() {
  const db = await readDB();
  return db.meta;
}

export async function saveTrendsAndDocs(trends, documents) {
  const db = await readDB();
  db.trends = trends;
  db.documents = documents;
  db.meta.lastRefresh = new Date().toISOString();
  await writeDB(db);
}

export async function saveGeneratedContent(item) {
  const db = await readDB();
  const entry = { id: 'gen_' + Date.now(), createdAt: new Date().toISOString(), ...item };
  db.generatedContent.unshift(entry);
  await writeDB(db);
  return entry;
}

export async function getSchedules() {
  const db = await readDB();
  return db.schedules;
}

export async function saveSchedule(schedule) {
  const db = await readDB();
  const idx = db.schedules.findIndex(s => s.id === schedule.id);
  if (idx >= 0) {
    db.schedules[idx] = { ...db.schedules[idx], ...schedule };
  } else {
    schedule.id = 'sch_' + Date.now();
    db.schedules.push(schedule);
  }
  await writeDB(db);
  return schedule;
}

export async function savePublishLog(log) {
  const db = await readDB();
  const entry = { id: 'pub_' + Date.now(), ...log };
  db.publishLogs.unshift(entry);
  await writeDB(db);
  return entry;
}

export async function getPublishLogs() {
  const db = await readDB();
  return db.publishLogs;
}