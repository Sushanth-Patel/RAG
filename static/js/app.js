/**
 * RAG Pipeline v2 — Modern Light/Dark Interactive Frontend
 * Features: Multi-session chat, document search/preview/delete, eval dashboard,
 * dark/light theme, Markdown export, copy answer/code, custom API token settings.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'agentic_rag_sessions_v2';
  const AUTH_KEY = 'agentic_rag_auth_token';
  const THEME_KEY = 'agentic_rag_theme';
  const API_BASE_KEY = 'agentic_rag_api_base';
  const DEFAULT_REMOTE_API = 'https://retrieval-augmented-generation-pipeline.onrender.com';

  function detectDefaultApiBase() {
    const saved = localStorage.getItem(API_BASE_KEY);
    if (saved !== null) return saved.replace(/\/$/, '');
    const host = window.location.hostname;
    if (host.endsWith('github.io')) return DEFAULT_REMOTE_API;
    return '';
  }

  const state = {
    searchMode: 'auto',
    apiBase: detectDefaultApiBase(),
    authToken: localStorage.getItem(AUTH_KEY) || 'demo-team-admin-key-not-for-production',
    theme: localStorage.getItem(THEME_KEY) || 'light',
    sessions: [],
    activeSessionId: null,
    documents: [],
    docFilter: '',
    pendingUploadFile: null,
    activePreviewFile: null,
    heartbeatTimer: null
  };

  const $ = (id) => document.getElementById(id);

  const DOM = {
    sidebar: $('sidebar'),
    toggleSidebarBtn: $('toggle-sidebar-btn'),
    newChatBtn: $('new-chat-btn'),
    clearChatsBtn: $('clear-chats-btn'),
    chatsList: $('chats-list'),
    docsList: $('docs-compact-list'),
    docCounter: $('doc-counter'),
    docSearchInput: $('doc-search-input'),
    sidebarUploadBtn: $('sidebar-upload-btn'),
    reindexBtn: $('reindex-button'),
    reindexBtnText: $('reindex-button-text'),

    statDocs: $('stat-docs-val'),
    statChunks: $('stat-chunks-val'),
    statSize: $('stat-size-val'),

    statusDot: $('backend-status-dot'),
    statusText: $('backend-status-text'),
    providerText: $('provider-chain-text'),
    modeTag: $('mode-tag-display'),
    activeTitle: $('active-chat-title'),

    viewport: $('chat-viewport'),
    welcome: $('welcome-container'),
    stream: $('messages-stream'),

    rateBanner: $('rate-limit-banner'),
    rateMsg: $('rate-limit-message'),
    guardBanner: $('guardrail-alert-banner'),
    guardMsg: $('guardrail-violation-reason'),
    closeGuardBtn: $('close-guardrail-btn'),

    input: $('chat-input'),
    webToggle: $('web-toggle-pill'),
    attachBtn: $('composer-attach-btn'),
    sendBtn: $('send-btn'),

    openEvalBtn: $('open-eval-btn'),
    exportChatBtn: $('export-chat-btn'),
    themeBtn: $('theme-toggle-btn'),
    moonIcon: $('theme-icon-moon'),
    sunIcon: $('theme-icon-sun'),
    openSettingsBtn: $('open-settings-btn'),

    // Upload Modal
    uploadModal: $('upload-modal'),
    closeUploadBtn: $('close-upload-modal-btn'),
    cancelUploadBtn: $('cancel-upload-btn'),
    submitUploadBtn: $('submit-upload-btn'),
    dropzone: $('upload-dropzone'),
    dropzoneBrowseBtn: $('dropzone-browse-btn'),
    dropzoneFile: $('dropzone-filename'),
    fileInput: $('upload-file-input'),
    reindexToggle: $('upload-reindex-toggle'),
    progressWrap: $('upload-progress-wrap'),
    progressBar: $('upload-progress-bar'),

    // Preview Modal
    previewModal: $('preview-modal'),
    previewName: $('preview-filename'),
    previewMeta: $('preview-meta'),
    previewContent: $('preview-content'),
    previewDeleteBtn: $('preview-delete-btn'),
    closePreviewBtn: $('close-preview-modal-btn'),

    // Eval Modal
    evalModal: $('eval-modal'),
    evalSubtitle: $('eval-subtitle'),
    evalBody: $('eval-body'),
    closeEvalBtn: $('close-eval-modal-btn'),

    // Settings Modal
    settingsModal: $('settings-modal'),
    apiBaseInput: $('api-base-input'),
    authTokenInput: $('auth-token-input'),
    closeSettingsBtn: $('close-settings-modal-btn'),
    cancelSettingsBtn: $('cancel-settings-btn'),
    saveSettingsBtn: $('save-settings-btn'),

    toasts: $('toast-container')
  };

  function init() {
    applyTheme(state.theme);
    loadSessions();
    bindEvents();
    checkHealth();
    fetchConfig();
    fetchDocuments();
    fetchStats();

    if (state.sessions.length === 0) {
      createSession();
    } else {
      switchSession(state.sessions[0].id);
    }

    if (state.heartbeatTimer) clearInterval(state.heartbeatTimer);
    state.heartbeatTimer = setInterval(checkHealth, 180000);
  }

  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem(THEME_KEY, state.theme);
    DOM.moonIcon?.classList.toggle('hidden', state.theme === 'dark');
    DOM.sunIcon?.classList.toggle('hidden', state.theme === 'light');
  }

  function toast(msg, type = 'ok') {
    if (!DOM.toasts) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    DOM.toasts.appendChild(el);
    setTimeout(() => el.remove(), 3200);
  }

  function authHeaders(json = true) {
    const h = { Authorization: `Bearer ${state.authToken}` };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }

  function formatBytes(bytes) {
    if (!bytes) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function apiUrl(path) {
    return `${state.apiBase}${path}`;
  }

  // ---------------- API Calls ----------------
  async function checkHealth() {
    try {
      const t0 = performance.now();
      const resp = await fetch(apiUrl('/health'));
      const ms = Math.round(performance.now() - t0);
      if (resp.ok) {
        DOM.statusDot.className = 'status-dot online';
        DOM.statusText.textContent = `Connected (${ms}ms)`;
      } else {
        DOM.statusDot.className = 'status-dot offline';
        DOM.statusText.textContent = 'Degraded';
      }
    } catch {
      DOM.statusDot.className = 'status-dot offline';
      DOM.statusText.textContent = 'Reconnecting...';
    }
  }

  async function fetchConfig() {
    try {
      const resp = await fetch(apiUrl('/config'));
      if (!resp.ok) return;
      const cfg = await resp.json();
      if (cfg.active_providers?.length) {
        DOM.providerText.textContent = cfg.active_providers.map((p) => p.toUpperCase()).join(' → ');
      }
      DOM.modeTag.textContent = cfg.is_live_ready ? 'Live LLM' : 'Fallback Mode';
    } catch { /* non-critical */ }
  }

  async function fetchStats() {
    try {
      const resp = await fetch(apiUrl('/stats'), { headers: authHeaders(false) });
      if (!resp.ok) return;
      const data = await resp.json();
      DOM.statDocs.textContent = data.document_count ?? '0';
      DOM.statChunks.textContent = data.chunk_count ?? '0';
      DOM.statSize.textContent = formatBytes(data.total_bytes || 0);
    } catch { /* non-critical */ }
  }

  async function fetchDocuments() {
    try {
      const resp = await fetch(apiUrl('/documents'), { headers: authHeaders(false) });
      if (!resp.ok) return;
      const data = await resp.json();
      state.documents = data.documents || [];
      renderDocuments();
    } catch { /* non-critical */ }
  }

  async function openPreview(filename) {
    state.activePreviewFile = filename;
    DOM.previewName.textContent = filename;
    DOM.previewMeta.textContent = 'Loading preview...';
    DOM.previewContent.textContent = '';
    DOM.previewModal.classList.remove('hidden');
    try {
      const resp = await fetch(apiUrl(`/documents/${encodeURIComponent(filename)}/preview`), {
        headers: authHeaders(false)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      DOM.previewMeta.textContent = `${formatBytes(data.size_bytes)} · ${data.total_chars.toLocaleString()} chars${data.truncated ? ' (truncated preview)' : ''}`;
      DOM.previewContent.textContent = data.content || '(Empty document)';
    } catch (err) {
      DOM.previewMeta.textContent = 'Failed to load preview';
      DOM.previewContent.textContent = String(err.message || err);
    }
  }

  async function deleteDocument(filename) {
    if (!confirm(`Delete "${filename}" from the knowledge base and reindex?`)) return;
    try {
      const resp = await fetch(apiUrl(`/documents/${encodeURIComponent(filename)}?reindex=true`), {
        method: 'DELETE',
        headers: authHeaders(false)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      DOM.previewModal.classList.add('hidden');
      toast(`Deleted ${filename}`);
      await Promise.all([fetchDocuments(), fetchStats()]);
    } catch (err) {
      toast(`Delete failed: ${err.message}`, 'err');
    }
  }

  async function openEvalModal() {
    DOM.evalModal.classList.remove('hidden');
    DOM.evalBody.innerHTML = 'Loading metrics...';
    try {
      const [statsRes, evalRes] = await Promise.all([
        fetch(apiUrl('/stats'), { headers: authHeaders(false) }),
        fetch(apiUrl('/eval/summary'))
      ]);
      const stats = statsRes.ok ? await statsRes.json() : null;
      const ev = evalRes.ok ? await evalRes.json() : null;

      let html = '';
      if (stats) {
        html += `<div class="eval-kpi-grid">
          <div class="eval-kpi"><div class="eval-kpi-val">${stats.document_count}</div><div class="eval-kpi-label">Indexed Docs</div></div>
          <div class="eval-kpi"><div class="eval-kpi-val">${stats.chunk_count}</div><div class="eval-kpi-label">Vector Chunks</div></div>
          <div class="eval-kpi"><div class="eval-kpi-val">${formatBytes(stats.total_bytes)}</div><div class="eval-kpi-label">Total Size</div></div>
          <div class="eval-kpi"><div class="eval-kpi-val">${ev ? ev.overall_pass_rate_pct + '%' : '—'}</div><div class="eval-kpi-label">Eval Pass Rate</div></div>
        </div>`;
      }
      if (ev && ev.total_cases > 0) {
        DOM.evalSubtitle.textContent = `Source: ${ev.source_file} · ${ev.provider} / ${ev.model} (${ev.total_passed}/${ev.total_cases} passed)`;
        html += '<div>';
        Object.entries(ev.category_breakdown || {}).forEach(([cat, info]) => {
          const pct = info.pass_rate_pct ?? 0;
          const label = cat.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
          html += `<div class="eval-row">
            <div class="eval-row-top"><span>${escapeHtml(label)}</span><span>${info.passed}/${info.total} (${pct}%)</span></div>
            <div class="eval-bar"><div class="eval-bar-fill" style="width:${pct}%"></div></div>
          </div>`;
        });
        html += '</div>';
      } else {
        DOM.evalSubtitle.textContent = 'No persisted eval results found yet.';
      }
      DOM.evalBody.innerHTML = html;
    } catch {
      DOM.evalBody.innerHTML = '<p>Unable to load metrics right now.</p>';
    }
  }

  async function reindexKB() {
    DOM.reindexBtn.disabled = true;
    DOM.reindexBtnText.textContent = 'Indexing...';
    try {
      const resp = await fetch(apiUrl('/reindex?strategy=semantic'), {
        method: 'POST',
        headers: authHeaders(false)
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      toast(`Reindexed ${data.chunks_indexed} semantic chunks`);
      fetchStats();
    } catch (err) {
      toast(`Reindex failed: ${err.message}`, 'err');
    } finally {
      DOM.reindexBtn.disabled = false;
      DOM.reindexBtnText.textContent = 'Reindex';
    }
  }

  // ---------------- Sessions ----------------
  function loadSessions() {
    try {
      state.sessions = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    } catch {
      state.sessions = [];
    }
  }

  function saveSessions() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.sessions));
    } catch { /* ignore */ }
  }

  function activeSession() {
    return state.sessions.find((s) => s.id === state.activeSessionId) || null;
  }

  function createSession() {
    const s = { id: 's_' + Date.now(), title: 'New Conversation', createdAt: new Date().toISOString(), messages: [] };
    state.sessions.unshift(s);
    saveSessions();
    switchSession(s.id);
  }

  function switchSession(id) {
    state.activeSessionId = id;
    const s = activeSession();
    if (!s) return;
    DOM.activeTitle.textContent = s.title;
    renderChats();
    renderMessages(s.messages);
  }

  function exportActiveChat() {
    const s = activeSession();
    if (!s || s.messages.length === 0) {
      toast('Nothing to export in this conversation yet.', 'err');
      return;
    }
    const md = [
      `# ${s.title}`,
      `_Exported ${new Date().toLocaleString()}_`,
      '',
      ...s.messages.map((m) => {
        const who = m.role === 'user' ? '### User' : '### Assistant';
        const src = m.sources?.length ? `\n\n**Sources:** ${m.sources.map((x) => `\`${x}\``).join(', ')}` : '';
        return `${who}\n\n${m.text}${src}\n\n---`;
      })
    ].join('\n');

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${s.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'rag-chat'}.md`;
    a.click();
    toast('Conversation exported as Markdown');
  }

  // ---------------- Markdown Renderer ----------------
  function renderMarkdown(raw) {
    let text = escapeHtml(raw || '');

    // Fenced code blocks
    const blocks = [];
    text = text.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = blocks.length;
      blocks.push(
        `<div class="code-block-wrap"><div class="code-block-head"><span>${lang || 'code'}</span><button class="code-copy-btn" data-code-idx="${idx}">Copy</button></div><pre><code>${code.trim()}</code></pre></div>`
      );
      return `@@CODEBLOCK_${idx}@@`;
    });

    // Inline code
    text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold / italic
    text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
    // Links
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

    // Simple tables & paragraphs
    const lines = text.split('\n');
    const out = [];
    let inList = null;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        continue;
      }
      if (/^@@CODEBLOCK_\d+@@$/.test(line)) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(line);
        continue;
      }
      if (line.startsWith('### ')) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(`<h3>${line.slice(4)}</h3>`);
      } else if (line.startsWith('## ')) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(`<h2>${line.slice(3)}</h2>`);
      } else if (line.startsWith('# ')) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(`<h1>${line.slice(2)}</h1>`);
      } else if (line.startsWith('&gt; ')) {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(`<blockquote>${line.slice(5)}</blockquote>`);
      } else if (/^[-*]\s+/.test(line)) {
        if (inList !== 'ul') {
          if (inList) out.push(`</${inList}>`);
          out.push('<ul>'); inList = 'ul';
        }
        out.push(`<li>${line.replace(/^[-*]\s+/, '')}</li>`);
      } else if (/^\d+\.\s+/.test(line)) {
        if (inList !== 'ol') {
          if (inList) out.push(`</${inList}>`);
          out.push('<ol>'); inList = 'ol';
        }
        out.push(`<li>${line.replace(/^\d+\.\s+/, '')}</li>`);
      } else {
        if (inList) { out.push(`</${inList}>`); inList = null; }
        out.push(`<p>${line}</p>`);
      }
    }
    if (inList) out.push(`</${inList}>`);

    let html = out.join('');
    blocks.forEach((b, idx) => { html = html.replace(`@@CODEBLOCK_${idx}@@`, b); });
    return html;
  }

  // ---------------- Rendering ----------------
  function renderChats() {
    DOM.chatsList.innerHTML = '';
    state.sessions.forEach((s) => {
      const div = document.createElement('div');
      div.className = `chat-item${s.id === state.activeSessionId ? ' active' : ''}`;
      div.innerHTML = `<span class="chat-item-title">${escapeHtml(s.title)}</span><button class="chat-del-btn" title="Delete">&times;</button>`;
      div.addEventListener('click', () => switchSession(s.id));
      div.querySelector('.chat-del-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        state.sessions = state.sessions.filter((x) => x.id !== s.id);
        saveSessions();
        if (state.sessions.length === 0) createSession();
        else switchSession(state.sessions[0].id);
      });
      DOM.chatsList.appendChild(div);
    });
  }

  function renderDocuments() {
    const q = state.docFilter.toLowerCase();
    const filtered = state.documents.filter((d) => !q || d.filename.toLowerCase().includes(q));
    DOM.docCounter.textContent = String(state.documents.length);
    DOM.docsList.innerHTML = '';

    filtered.forEach((d) => {
      const ext = (d.suffix || '').replace('.', '') || 'doc';
      const row = document.createElement('div');
      row.className = 'doc-item';
      row.innerHTML = `
        <div class="doc-item-main" title="Preview ${escapeHtml(d.filename)} (${formatBytes(d.size_bytes)})">
          <span class="doc-ext">${escapeHtml(ext)}</span>
          <span class="doc-name">${escapeHtml(d.filename)}</span>
        </div>
        <div class="doc-actions">
          <button class="doc-act-btn del" title="Delete">✕</button>
        </div>
      `;
      row.querySelector('.doc-item-main').addEventListener('click', () => openPreview(d.filename));
      row.querySelector('.doc-act-btn.del').addEventListener('click', (e) => {
        e.stopPropagation();
        deleteDocument(d.filename);
      });
      DOM.docsList.appendChild(row);
    });
  }

  function renderMessages(messages) {
    DOM.stream.innerHTML = '';
    DOM.welcome.classList.toggle('hidden', messages.length > 0);
    messages.forEach((m) => appendMessageEl(m));
    DOM.viewport.scrollTop = DOM.viewport.scrollHeight;
  }

  function appendMessageEl(m) {
    const wrap = document.createElement('div');
    wrap.className = `msg ${m.role}`;

    const bubble = document.createElement('div');
    bubble.className = 'msg-bubble md-body';

    if (m.role === 'user') {
      bubble.textContent = m.text;
    } else {
      bubble.innerHTML = renderMarkdown(m.text);

      // Copy code block listeners
      bubble.querySelectorAll('.code-copy-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const code = btn.closest('.code-block-wrap')?.querySelector('code')?.textContent || '';
          navigator.clipboard?.writeText(code);
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
        });
      });

      // Citations
      const intSources = m.sources || [];
      const webSources = m.structured_sources?.web || [];
      if (intSources.length || webSources.length) {
        const meta = document.createElement('div');
        meta.className = 'msg-meta';
        intSources.forEach((s) => {
          const chip = document.createElement('button');
          chip.className = 'source-chip';
          chip.textContent = `📄 ${s}`;
          chip.title = 'Click to preview document';
          chip.addEventListener('click', () => openPreview(s));
          meta.appendChild(chip);
        });
        webSources.forEach((w) => {
          if (!w?.url) return;
          const a = document.createElement('a');
          a.className = 'source-chip web';
          a.href = w.url;
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
          a.textContent = `🌐 ${w.title || w.url}`;
          meta.appendChild(a);
        });
        bubble.appendChild(meta);
      }
    }

    wrap.appendChild(bubble);

    if (m.role === 'assistant') {
      const actions = document.createElement('div');
      actions.className = 'msg-actions';
      const copyBtn = document.createElement('button');
      copyBtn.className = 'action-pill';
      copyBtn.textContent = 'Copy answer';
      copyBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(m.text);
        copyBtn.textContent = 'Copied!';
        setTimeout(() => { copyBtn.textContent = 'Copy answer'; }, 1500);
      });
      actions.appendChild(copyBtn);

      if (m.latencyMs) {
        const lat = document.createElement('span');
        lat.textContent = `${m.latencyMs}ms`;
        actions.appendChild(lat);
      }
      const piiCount = m.pii_redactions ? Object.values(m.pii_redactions).reduce((a, b) => a + b, 0) : 0;
      if (piiCount > 0) {
        const badge = document.createElement('span');
        badge.className = 'pii-badge';
        badge.textContent = `${piiCount} PII redacted`;
        actions.appendChild(badge);
      }
      wrap.appendChild(actions);
    }

    DOM.stream.appendChild(wrap);
  }

  // ---------------- Send Query ----------------
  async function handleSend(textOverride) {
    const query = (textOverride ?? DOM.input.value).trim();
    if (!query) return;

    const s = activeSession();
    if (!s) return;

    DOM.welcome.classList.add('hidden');
    DOM.guardBanner.classList.add('hidden');
    DOM.rateBanner.classList.add('hidden');

    if (s.messages.length === 0) {
      s.title = query.slice(0, 42) + (query.length > 42 ? '…' : '');
      DOM.activeTitle.textContent = s.title;
      renderChats();
    }

    const userMsg = { role: 'user', text: query };
    s.messages.push(userMsg);
    appendMessageEl(userMsg);
    DOM.input.value = '';
    DOM.input.style.height = 'auto';
    DOM.sendBtn.disabled = true;
    saveSessions();

    // Typing placeholder
    const loader = document.createElement('div');
    loader.className = 'msg assistant';
    loader.innerHTML = `<div class="msg-bubble"><div class="typing-dots"><span></span><span></span><span></span></div></div>`;
    DOM.stream.appendChild(loader);
    DOM.viewport.scrollTop = DOM.viewport.scrollHeight;

    const t0 = performance.now();
    try {
      const history = s.messages.slice(-6).map((m) => ({ role: m.role, content: m.text }));
      const resp = await fetch(apiUrl('/query'), {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ query, conversation_history: history, search_mode: state.searchMode })
      });

      loader.remove();

      if (resp.status === 400) {
        const err = await resp.json();
        DOM.guardMsg.textContent = err.detail?.reason || 'Query rejected by safety guardrail.';
        DOM.guardBanner.classList.remove('hidden');
        return;
      }
      if (resp.status === 429) {
        DOM.rateMsg.textContent = 'Rate limit reached. Please retry shortly.';
        DOM.rateBanner.classList.remove('hidden');
        return;
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const data = await resp.json();
      const assistantMsg = {
        role: 'assistant',
        text: data.answer || 'No answer returned.',
        sources: data.sources || [],
        structured_sources: data.structured_sources || { internal: [], web: [] },
        pii_redactions: data.pii_redactions || {},
        latencyMs: Math.round(performance.now() - t0)
      };
      s.messages.push(assistantMsg);
      appendMessageEl(assistantMsg);
      saveSessions();
      DOM.viewport.scrollTop = DOM.viewport.scrollHeight;
    } catch (err) {
      loader.remove();
      toast(`Query failed: ${err.message}`, 'err');
    }
  }

  // ---------------- Upload ----------------
  function setPendingFile(file) {
    state.pendingUploadFile = file;
    DOM.dropzoneFile.textContent = file ? `${file.name} (${formatBytes(file.size)})` : 'No file selected';
    DOM.submitUploadBtn.disabled = !file;
  }

  async function submitUpload() {
    if (!state.pendingUploadFile) return;
    DOM.submitUploadBtn.disabled = true;
    DOM.progressWrap.classList.remove('hidden');
    DOM.progressBar.style.width = '45%';

    const form = new FormData();
    form.append('file', state.pendingUploadFile);

    try {
      const reindex = DOM.reindexToggle.checked;
      const resp = await fetch(apiUrl(`/upload?reindex=${reindex}`), {
        method: 'POST',
        headers: { Authorization: `Bearer ${state.authToken}` },
        body: form
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.detail || `HTTP ${resp.status}`);
      }
      DOM.progressBar.style.width = '100%';
      const data = await resp.json();
      toast(`Uploaded ${data.filename} (${data.chunks_indexed} chunks indexed)`);
      setTimeout(() => {
        DOM.uploadModal.classList.add('hidden');
        DOM.progressWrap.classList.add('hidden');
        DOM.progressBar.style.width = '0%';
        setPendingFile(null);
      }, 450);
      await Promise.all([fetchDocuments(), fetchStats()]);
    } catch (err) {
      DOM.progressWrap.classList.add('hidden');
      DOM.submitUploadBtn.disabled = false;
      toast(`Upload failed: ${err.message}`, 'err');
    }
  }

  // ---------------- Event Wiring ----------------
  function bindEvents() {
    DOM.toggleSidebarBtn?.addEventListener('click', () => DOM.sidebar.classList.toggle('collapsed'));
    DOM.newChatBtn?.addEventListener('click', createSession);
    DOM.clearChatsBtn?.addEventListener('click', () => {
      if (!confirm('Clear all saved conversations?')) return;
      state.sessions = [];
      createSession();
    });

    DOM.docSearchInput?.addEventListener('input', (e) => {
      state.docFilter = e.target.value;
      renderDocuments();
    });

    DOM.reindexBtn?.addEventListener('click', reindexKB);
    DOM.themeBtn?.addEventListener('click', () => applyTheme(state.theme === 'dark' ? 'light' : 'dark'));
    DOM.exportChatBtn?.addEventListener('click', exportActiveChat);
    DOM.openEvalBtn?.addEventListener('click', openEvalModal);
    DOM.closeEvalBtn?.addEventListener('click', () => DOM.evalModal.classList.add('hidden'));
    DOM.closeGuardBtn?.addEventListener('click', () => DOM.guardBanner.classList.add('hidden'));

    // Settings
    DOM.openSettingsBtn?.addEventListener('click', () => {
      if (DOM.apiBaseInput) DOM.apiBaseInput.value = state.apiBase;
      DOM.authTokenInput.value = state.authToken;
      DOM.settingsModal.classList.remove('hidden');
    });
    const closeSettings = () => DOM.settingsModal.classList.add('hidden');
    DOM.closeSettingsBtn?.addEventListener('click', closeSettings);
    DOM.cancelSettingsBtn?.addEventListener('click', closeSettings);
    DOM.saveSettingsBtn?.addEventListener('click', () => {
      if (DOM.apiBaseInput) {
        const nextBase = DOM.apiBaseInput.value.trim().replace(/\/$/, '');
        state.apiBase = nextBase;
        localStorage.setItem(API_BASE_KEY, nextBase);
      }
      const val = DOM.authTokenInput.value.trim();
      if (val) {
        state.authToken = val;
        localStorage.setItem(AUTH_KEY, val);
      }
      toast('Settings saved');
      checkHealth();
      fetchConfig();
      fetchDocuments();
      fetchStats();
      closeSettings();
    });

    // Mode pills
    document.querySelectorAll('.mode-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mode-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        state.searchMode = btn.dataset.mode;
        DOM.webToggle.classList.toggle('active', state.searchMode === 'auto' || state.searchMode === 'web');
      });
    });

    DOM.webToggle?.addEventListener('click', () => {
      const nextMode = state.searchMode === 'internal' ? 'auto' : 'internal';
      state.searchMode = nextMode;
      document.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.mode === nextMode));
      DOM.webToggle.classList.toggle('active', nextMode !== 'internal');
      toast(`Search mode: ${nextMode.toUpperCase()}`);
    });

    // Suggestion cards
    document.querySelectorAll('.suggestion-card').forEach((card) => {
      card.addEventListener('click', () => {
        if (card.dataset.mode) {
          state.searchMode = card.dataset.mode;
          document.querySelectorAll('.mode-pill').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.searchMode));
        }
        handleSend(card.dataset.query);
      });
    });

    // Composer input
    DOM.input?.addEventListener('input', () => {
      DOM.sendBtn.disabled = !DOM.input.value.trim();
      DOM.input.style.height = 'auto';
      DOM.input.style.height = Math.min(DOM.input.scrollHeight, 160) + 'px';
    });
    DOM.input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        handleSend();
      }
    });
    DOM.sendBtn?.addEventListener('click', () => handleSend());

    // Upload modal
    const openUpload = () => DOM.uploadModal.classList.remove('hidden');
    const closeUpload = () => DOM.uploadModal.classList.add('hidden');
    DOM.sidebarUploadBtn?.addEventListener('click', openUpload);
    DOM.attachBtn?.addEventListener('click', openUpload);
    DOM.closeUploadBtn?.addEventListener('click', closeUpload);
    DOM.cancelUploadBtn?.addEventListener('click', closeUpload);
    DOM.dropzoneBrowseBtn?.addEventListener('click', () => DOM.fileInput.click());
    DOM.fileInput?.addEventListener('change', (e) => setPendingFile(e.target.files[0] || null));
    DOM.submitUploadBtn?.addEventListener('click', submitUpload);

    DOM.dropzone?.addEventListener('dragover', (e) => { e.preventDefault(); DOM.dropzone.classList.add('dragover'); });
    DOM.dropzone?.addEventListener('dragleave', () => DOM.dropzone.classList.remove('dragover'));
    DOM.dropzone?.addEventListener('drop', (e) => {
      e.preventDefault();
      DOM.dropzone.classList.remove('dragover');
      setPendingFile(e.dataTransfer.files[0] || null);
    });

    // Preview modal
    DOM.closePreviewBtn?.addEventListener('click', () => DOM.previewModal.classList.add('hidden'));
    DOM.previewDeleteBtn?.addEventListener('click', () => {
      if (state.activePreviewFile) deleteDocument(state.activePreviewFile);
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        createSession();
      } else if (e.key === 'Escape') {
        DOM.uploadModal.classList.add('hidden');
        DOM.previewModal.classList.add('hidden');
        DOM.evalModal.classList.add('hidden');
        DOM.settingsModal.classList.add('hidden');
      }
    });
  }

  init();
})();
