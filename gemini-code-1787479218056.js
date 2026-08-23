import { fetchTrends, refreshTrends, generateContent, publishPost, fetchPublishHistory, triggerPipelineNow, retrieveRAG } from './api.js';
import { renderOverview, renderTrendGrid, renderCharts } from './dashboard.js';
import { escapeHtml, formatDateTime } from './utils.js';

let appState = {
  trends: [],
  selectedTrend: null,
  activeRoute: 'dashboard'
};

async function init() {
  bindNavigation();
  bindGlobalEvents();
  await loadDashboard();
}

function bindNavigation() {
  window.addEventListener('hashchange', handleRouting);
  handleRouting();
}

function handleRouting() {
  const hash = window.location.hash || '#/';
  const views = ['dashboard', 'studio', 'automation', 'settings', 'detail'];
  views.forEach(v => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.hidden = true;
  });

  if (hash.startsWith('#/studio')) {
    document.getElementById('view-studio').hidden = false;
    setupStudioView();
  } else if (hash.startsWith('#/automation')) {
    document.getElementById('view-automation').hidden = false;
    setupAutomationView();
  } else if (hash.startsWith('#/trend/')) {
    document.getElementById('view-detail').hidden = false;
    const trendId = hash.replace('#/trend/', '');
    renderDetailView(trendId);
  } else {
    document.getElementById('view-dashboard').hidden = false;
  }
}

async function loadDashboard() {
  const { trends } = await fetchTrends();
  appState.trends = trends;
  renderOverview(trends);
  renderTrendGrid(trends, (t) => {
    window.location.hash = `#/trend/${t.id}`;
  });
  renderCharts(trends);
}

function bindGlobalEvents() {
  document.getElementById('refresh-trends-btn').addEventListener('click', async () => {
    const btn = document.getElementById('refresh-trends-btn');
    btn.textContent = 'Syncing...';
    await refreshTrends();
    await loadDashboard();
    btn.textContent = 'Refresh Trends';
  });

  document.getElementById('trigger-pipeline-now').addEventListener('click', async () => {
    const btn = document.getElementById('trigger-pipeline-now');
    btn.textContent = 'Running Pipeline...';
    await triggerPipelineNow();
    btn.textContent = 'Run Pipeline Now';
    alert('Automation Pipeline executed successfully! Check the Scheduler/History tab.');
  });
}

function setupStudioView() {
  const select = document.getElementById('studio-trend-select');
  select.innerHTML = appState.trends.map(t => `<option value="${t.id}">${escapeHtml(t.topic)} (${t.category})</option>`).join('');

  document.getElementById('studio-form').onsubmit = async (e) => {
    e.preventDefault();
    const trendId = select.value;
    const trend = appState.trends.find(t => t.id === trendId);
    
    const res = await generateContent({
      trendId,
      topic: trend.topic,
      platform: document.getElementById('studio-platform').value,
      tone: document.getElementById('studio-tone').value,
      audience: document.getElementById('studio-audience').value
    });

    if (res.success) {
      document.getElementById('studio-output').hidden = false;
      document.getElementById('studio-post-preview').value = res.content;
      
      const citationsDiv = document.getElementById('studio-citations');
      citationsDiv.innerHTML = res.citations.map((c, i) => `
        <div class="doc-card">
          <strong>Source ${i+1}: ${escapeHtml(c.title)}</strong>
          <p class="hint">${escapeHtml(c.snippet)}</p>
          <span class="pill">Similarity: ${c.score}</span>
        </div>
      `).join('');

      const valMsg = document.getElementById('studio-validation-msg');
      valMsg.innerHTML = res.validation.isValid 
        ? `<span class="badge-live">Passed Safety & Length Validation (${res.validation.characterCount} chars)</span>`
        : `<span class="badge-demo">Validation Issues: ${res.validation.errors.join(', ')}</span>`;
    }
  };

  document.getElementById('studio-publish-btn').onclick = async () => {
    const content = document.getElementById('studio-post-preview').value;
    const platform = document.getElementById('studio-platform').value;
    const res = await publishPost(null, platform, content, {});
    alert(`Status: ${res.result.status}\nMessage: ${res.result.message}`);
  };
}

async function setupAutomationView() {
  const { history } = await fetchPublishHistory();
  const tbody = document.getElementById('history-tbody');
  tbody.innerHTML = (history || []).map(h => `
    <tr>
      <td>${formatDateTime(h.publishedAt)}</td>
      <td><strong>${escapeHtml(h.trendTopic || 'Grounded Post')}</strong></td>
      <td>${escapeHtml(h.platform)}</td>
      <td><span class="${h.status === 'PUBLISHED' ? 'badge-live' : 'badge-demo'}">${h.status}</span></td>
      <td>${escapeHtml(h.mode || 'DEMO')}</td>
      <td><small>${escapeHtml(h.content.slice(0, 75))}...</small></td>
    </tr>
  `).join('') || `<tr><td colspan="6" class="hint">No publish runs recorded yet. Trigger pipeline above.</td></tr>`;
}

async function renderDetailView(trendId) {
  const trend = appState.trends.find(t => t.id === trendId);
  const root = document.getElementById('view-detail');
  if (!trend) return;

  const ragRes = await retrieveRAG(trend.topic, trend.id);
  root.innerHTML = `
    <button class="btn-ghost" onclick="window.location.hash='#/'">&larr; Back to Dashboard</button>
    <div class="panel" style="margin-top: 1rem;">
      <h1>${escapeHtml(trend.topic)}</h1>
      <p class="lede">${escapeHtml(trend.summary)}</p>
      <hr class="divider"/>
      <h3>Verified RAG Source Documents & Semantic Scores</h3>
      ${ragRes.results.map(r => `
        <div class="doc-card" style="margin-bottom: 0.8rem;">
          <div style="display:flex; justify-content:space-between;">
            <strong>${escapeHtml(r.title)}</strong>
            <span class="pill">Score: ${r.score}</span>
          </div>
          <p>${escapeHtml(r.snippet)}</p>
          <a href="${escapeHtml(r.url)}" target="_blank" class="hint">View Source Link</a>
        </div>
      `).join('')}
      <button class="btn" onclick="window.location.hash='#/studio'">Open in Content Studio</button>
    </div>
  `;
}

init();