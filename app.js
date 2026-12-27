// 樂透研究室｜極簡零廢話・iPhone 13 Pro Max 單行對齊四分頁前台

const state = {
  manifest: null,
  data: null,
  lab: null,
  reviews: null,
  historyCache: {},
  activeTab: 'picks',
  selectedBallByGame: { 0: null, 1: null, 2: null },
  copiedGameId: null,
  wallFilter: { game: 'all', status: 'all', query: '' },
  labGameId: 0,
  labMethodId: 0,
  labSampleLimit: 25,
  historyGameId: 0,
  historySearch: '',
  historyLimit: 15,
  ballSortBy: 'total',
  ballShowAll: false,
};

const WD_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const pad2 = (n) => String(n).padStart(2, '0');
const fmtMoney = (v) => (v == null ? '待核' : `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`);
const fmtSignedMoney = (v) => (v == null ? '待核' : `${v > 0 ? '+' : v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`);
const fmtPct = (v, d = 2) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`);
const fmtNum = (v, d = 2) => (v == null || Number.isNaN(v) ? '—' : Number(v).toFixed(d));

function fmtShortDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return '—';
  const wd = WD_ZH[new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getUTCDay()];
  return `${dateStr.slice(5, 7)}/${dateStr.slice(8, 10)}(${wd})`;
}

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function renderConfMeter(gid, conf, singleTheo) {
  const val = conf && conf.value != null ? conf.value : null;
  if (val == null) {
    return `<span class="conf-meter"><span class="conf-title">信心指數</span><span class="conf-val">—</span></span>`;
  }
  // 條寬依單注理論覆蓋率為基準刻度（上限 100%），直覺對比各組相對高低
  const refMax = Math.max((singleTheo || 0.12) * 100 * 1.15, 3);
  const barPct = Math.max(8, Math.min(100, (val / refMax) * 100));
  return `
    <span class="conf-meter">
      <span class="conf-title">信心指數</span>
      <span class="conf-bar"><span class="conf-fill g${gid}" style="width:${barPct.toFixed(1)}%"></span></span>
      <span class="conf-val">${val.toFixed(2)}%</span>
    </span>`;
}

function preserveInputFocus(inputId, renderFn) {
  const active = document.activeElement;
  const shouldRestore = active && active.id === inputId;
  const selStart = shouldRestore ? active.selectionStart : null;
  const selEnd = shouldRestore ? active.selectionEnd : null;
  renderFn();
  if (shouldRestore) {
    const next = document.getElementById(inputId);
    if (next) {
      next.focus();
      if (selStart != null && selEnd != null) {
        try { next.setSelectionRange(selStart, selEnd); } catch {}
      }
    }
  }
}

async function fetchJson(relPath) {
  const res = await fetch(`./${relPath}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function loadInitialData() {
  try {
    const manifest = await fetchJson('manifest.json');
    state.manifest = manifest;
    const [data, lab, reviews, h0, h1, h2] = await Promise.all([
      fetchJson(manifest.files.data),
      fetchJson(manifest.files.lab),
      fetchJson(manifest.files.reviews),
      fetchJson(manifest.files.history[0]),
      fetchJson(manifest.files.history[1]),
      fetchJson(manifest.files.history[2]),
    ]);
    state.data = data;
    state.lab = lab;
    state.reviews = reviews;
    state.historyCache[0] = h0.draws || [];
    state.historyCache[1] = h1.draws || [];
    state.historyCache[2] = h2.draws || [];
    renderActiveTab();
  } catch (err) {
    document.getElementById('panel-picks').innerHTML =
      `<div class="card"><div class="empty-state">載入失敗：${esc(err.message)}</div></div>`;
  }
}

async function ensureHistoryLoaded(gameId) {
  if (state.historyCache[gameId]) return state.historyCache[gameId];
  const payload = await fetchJson(state.manifest.files.history[gameId]);
  state.historyCache[gameId] = payload.draws || [];
  return state.historyCache[gameId];
}

function renderActiveTab() {
  if (!state.data) return;
  if (state.activeTab === 'picks') renderPicksTab();
  if (state.activeTab === 'wall') renderWallTab();
  if (state.activeTab === 'lab') renderLabTab();
  if (state.activeTab === 'history') renderHistoryTab();
}

// =========================================================================
// 分頁 1：選號（零廢話、每組直覺顯示信心指數與單行球號）
// =========================================================================
function renderPicksTab() {
  const container = document.getElementById('panel-picks');
  const cardsHtml = [0, 1, 2].map((gid) => {
    const c = state.data.cards[gid];
    const lk = c.formalLock;
    const selected = state.selectedBallByGame[gid];

    if (!lk) {
      return `
        <article class="card">
          <div class="card-header">
            <div class="card-title-left"><span class="game-badge g${gid}">${esc(c.gameName)}</span></div>
            <span class="status-chip warn">未鎖</span>
          </div>
          <div class="empty-state">${esc(c.schedule?.reason || '尚未鎖單')}</div>
        </article>`;
    }

    const renderGroup = (label, pair, conf) => {
      const ballsHtml = pair.main.map((b) => {
        const isSel = selected && selected.zone === 'main' && selected.ball === b;
        return `<button type="button" class="ball-btn g${gid} ${isSel ? 'is-selected' : ''}" data-action="inspect-ball" data-game="${gid}" data-zone="main" data-ball="${b}">${pad2(b)}</button>`;
      }).join('');
      const z2Html = gid === 0 && pair.zone2 != null
        ? `<span class="zone-divider" aria-hidden="true"></span><button type="button" class="ball-btn z2 ${selected && selected.zone === 'zone2' && selected.ball === pair.zone2 ? 'is-selected' : ''}" data-action="inspect-ball" data-game="${gid}" data-zone="zone2" data-ball="${pair.zone2}" title="第二區">${pad2(pair.zone2)}</button>`
        : '';
      return `
        <div class="group-block">
          <div class="group-head">
            <span class="group-label">${label} 組</span>
            ${renderConfMeter(gid, conf, c.theoretical?.singleProb)}
          </div>
          <div class="ball-row">${ballsHtml}${z2Html}</div>
        </div>`;
    };

    let drawerHtml = '';
    if (selected) {
      const list = selected.zone === 'zone2' ? (lk.zone2Details || []) : (lk.mainDetails || []);
      const info = list.find((d) => d.ball === selected.ball);
      if (info) {
        drawerHtml = `
          <div class="ball-drawer">
            <div class="drawer-hd">
              <strong>${selected.zone === 'zone2' ? '二區' : '主區'} ${pad2(info.ball)} · #${info.finalRank + 1} (${esc(info.bucket)})</strong>
              <button type="button" class="btn-sm" data-action="close-drawer" data-game="${gid}">收合</button>
            </div>
            <div class="kv-grid">
              <div>總次 <strong>${info.totalCount}</strong> (${info.r10}/${info.r30}/${info.r100})</div>
              <div>遺漏 <strong>${info.gap}</strong> / 均 ${info.sampleInsufficient ? '—' : fmtNum(info.avgGap, 1)}</div>
              <div>f #${info.rankF + 1}: <strong>${fmtNum(info.contribF, 2)}</strong></div>
              <div>g #${info.rankG + 1}: <strong>${fmtNum(info.contribG, 2)}</strong></div>
              <div>h #${info.rankH + 1}: <strong>${fmtNum(info.contribH, 2)}</strong></div>
              <div>總分 <strong>${fmtNum(info.totalScore, 2)}</strong></div>
            </div>
          </div>`;
      }
    }

    const isCopied = state.copiedGameId === gid;

    return `
      <article class="card">
        <div class="card-header">
          <div class="card-title-left">
            <span class="game-badge g${gid}">${esc(c.gameName)}</span>
            <span class="period-inline">${esc(lk.targetPeriod)}</span>
            <span class="date-inline">${fmtShortDate(lk.scheduledDate)}</span>
          </div>
          <div class="card-title-right">
            <span class="status-chip ok">已鎖</span>
            <button type="button" class="btn-sm" data-action="copy-picks" data-game="${gid}">${isCopied ? '已複製' : '複製'}</button>
          </div>
        </div>
        ${renderGroup('A', lk.pairA, lk.confidenceA)}
        ${renderGroup('B', lk.pairB, lk.confidenceB)}
        ${drawerHtml}
      </article>`;
  }).join('');

  container.innerHTML = `<div class="grid-cards">${cardsHtml}</div>`;
}

// =========================================================================
// 分頁 2：檢討牆
// =========================================================================
function renderWallTab() {
  const container = document.getElementById('panel-wall');
  const fin = state.reviews.overallFinancials;
  const r30 = state.reviews.perGameRecent30;
  const { game, status, query } = state.wallFilter;

  const filtered = state.reviews.cards.filter((card) => {
    if (game !== 'all' && String(card.gameId) !== game) return false;
    if (status !== 'all' && card.wallGroup !== status) return false;
    if (query.trim()) {
      const q = query.trim();
      const hay = `${card.targetPeriod} ${card.scheduledDate} ${card.actualDrawDate || ''} ${card.gameName}`;
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const renderBallCheckRow = (label, pair, gid, matchObj) => {
    const hitSet = new Set(matchObj?.hitNumbers || []);
    const balls = pair.main.map((b) => `<span class="ball-static ${hitSet.has(b) ? 'hit' : ''}">${pad2(b)}</span>`).join('');
    const z2 = gid === 0 && pair.zone2 != null
      ? `<span class="zone-divider"></span><span class="ball-static ${matchObj?.extraHit ? 'hit' : 'extra'}">${pad2(pair.zone2)}</span>`
      : '';
    return `<div class="wall-row"><span class="wall-row-label">${label}</span><div class="ball-row">${balls}${z2}</div></div>`;
  };

  const chipMap = {
    awaiting_draw: { label: '待開獎', cls: 'muted' },
    matched_pending_payout: { label: '待核價', cls: 'warn' },
    settled: { label: '已結算', cls: 'ok' },
  };

  const cardsHtml = filtered.map((c) => {
    const res = c.result;
    const st = chipMap[c.wallGroup] || { label: c.wallGroup, cls: 'muted' };
    const drawRow = res
      ? `<div class="wall-row"><span class="wall-row-label">開獎</span><div class="ball-row">${res.main.map((b) => `<span class="ball-static">${pad2(b)}</span>`).join('')}${res.extra != null ? `<span class="zone-divider"></span><span class="ball-static extra">${pad2(res.extra)}</span>` : ''}</div></div>`
      : '';
    return `
      <article class="card">
        <div class="card-header">
          <div class="card-title-left">
            <span class="game-badge g${c.gameId}">${esc(c.gameName)}</span>
            <span class="period-inline">${esc(c.targetPeriod)}</span>
            <span class="date-inline">${fmtShortDate(c.actualDrawDate || c.scheduledDate)}</span>
          </div>
          <span class="status-chip ${st.cls}">${st.label}</span>
        </div>
        ${drawRow}
        ${renderBallCheckRow('A組', c.pairA, c.gameId, res?.groupA)}
        ${renderBallCheckRow('B組', c.pairB, c.gameId, res?.groupB)}
      </article>`;
  }).join('');

  const recent30Rows = [0, 1, 2].map((gid) => {
    const s = r30[gid];
    const gName = state.data.cards[gid].gameName;
    if (!s || s.n === 0) {
      return `<tr><td>${esc(gName)}</td><td class="num">0</td><td class="num">—</td><td class="num">—</td><td class="num">待開獎</td></tr>`;
    }
    return `<tr><td>${esc(gName)}</td><td class="num">${s.n}</td><td class="num">${s.groupA.wins}/${s.groupB.wins}</td><td class="num">${s.either.wins}</td><td class="num">${fmtSignedMoney(s.financials.netTotal)}</td></tr>`;
  }).join('');

  container.innerHTML = `
    <div class="section-stack">
      <div class="kpi-strip">
        <div class="kpi-box"><div class="kpi-label">已鎖成本</div><div class="kpi-val">${fmtMoney(fin.lockedTheoreticalCost)}</div></div>
        <div class="kpi-box"><div class="kpi-label">已核成本</div><div class="kpi-val">${fmtMoney(fin.settleableCost)}</div></div>
        <div class="kpi-box"><div class="kpi-label">已核回收</div><div class="kpi-val">${fmtMoney(fin.totalReturn)}</div></div>
        <div class="kpi-box"><div class="kpi-label">已核淨額</div><div class="kpi-val">${fmtSignedMoney(fin.netTotal)}</div></div>
        <div class="kpi-box"><div class="kpi-label">ROI</div><div class="kpi-val">${fin.roiPct == null ? '待核' : `${fin.roiPct.toFixed(1)}%`}</div></div>
        <div class="kpi-box"><div class="kpi-label">待核/待開</div><div class="kpi-val">${fin.pendingPayoutCount}/${fin.awaitingDrawCount}</div></div>
      </div>

      <div class="filter-bar">
        <select id="wall-game-filter" aria-label="彩種">
          <option value="all" ${game === 'all' ? 'selected' : ''}>全彩</option>
          <option value="0" ${game === '0' ? 'selected' : ''}>威力</option>
          <option value="1" ${game === '1' ? 'selected' : ''}>大樂</option>
          <option value="2" ${game === '2' ? 'selected' : ''}>539</option>
        </select>
        <select id="wall-status-filter" aria-label="狀態">
          <option value="all" ${status === 'all' ? 'selected' : ''}>全狀態</option>
          <option value="awaiting_draw" ${status === 'awaiting_draw' ? 'selected' : ''}>待開獎</option>
          <option value="matched_pending_payout" ${status === 'matched_pending_payout' ? 'selected' : ''}>待核價</option>
          <option value="settled" ${status === 'settled' ? 'selected' : ''}>已結算</option>
        </select>
        <input id="wall-query-input" type="search" placeholder="期號/日期" value="${esc(query)}" />
      </div>

      ${cardsHtml || '<div class="card"><div class="empty-state">查無紀錄</div></div>'}

      <div class="card">
        <div class="card-subhd"><h2>近 30 期前瞻</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>彩種</th><th class="num">n</th><th class="num">A/B中</th><th class="num">任一</th><th class="num">淨額</th></tr></thead>
            <tbody>${recent30Rows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

// =========================================================================
// 分頁 3：驗證
// =========================================================================
function renderLabTab() {
  const container = document.getElementById('panel-lab');
  const gid = state.labGameId;
  const mid = state.labMethodId;
  const g = state.lab.games[gid];
  const bt = g.backtests[mid];

  const provenanceRows = [0, 1, 2].map((id) => {
    const lg = state.lab.games[id];
    const cp = lg.completeness || state.data.cards[id].completeness;
    const prov = cp.provenance || {};
    const reschedCount = (cp.rescheduledDates || []).length;
    return `
      <tr>
        <td><strong>${esc(lg.gameName)}</strong></td>
        <td class="num">${cp.dedupedCount.toLocaleString('en-US')}</td>
        <td class="num">${(prov.crossCheckedOomao ?? 0).toLocaleString('en-US')}/${prov.crossCheckedLotto8 ?? 0}</td>
        <td class="num">${prov.crossCheckMismatches ?? 0}</td>
        <td class="num">${cp.periodGaps.length}/${reschedCount}/${cp.missingScheduledDates.length}</td>
        <td><span class="status-chip ${cp.payoutVerifiableCount > 0 ? 'ok' : 'warn'}">${cp.payoutVerifiableCount > 0 ? '已核' : '待核'}</span></td>
      </tr>`;
  }).join('');

  const totalQualifiedAll36 = [0, 1, 2].reduce((acc, id) => acc + state.lab.games[id].discovery.qualifiedCount, 0);
  const ruleRows = g.discovery.rules.map((r) => `
    <tr>
      <td>${r.ruleIdx + 1}.${esc(r.ruleName)}</td>
      <td class="num">${r.tailW}/${r.tailN}</td>
      <td class="num">${fmtNum(r.pRaw, 4)}</td>
      <td class="num">${fmtNum(r.pAdj, 4)}</td>
      <td class="num">${r.forward.w}/${r.forward.n}</td>
      <td><span class="status-chip ${r.qualified ? 'ok' : 'muted'}">${r.qualified ? '通過' : '未用'}</span></td>
    </tr>`).join('');

  const phenRows = g.phenomena.phenomena.map((p) => `
    <tr>
      <td>${esc(p.nameZh)}</td>
      <td class="num">${p.trainA}/${p.trainN}</td>
      <td class="num">${fmtNum(p.oddsRatioR, 3)}</td>
      <td class="num">${p.valA}/${p.valN}</td>
      <td class="num">${p.evidenceRatio == null ? '—' : fmtNum(p.evidenceRatio, 2)}</td>
      <td><span class="status-chip ${p.passed ? 'ok' : 'muted'}">${p.passed ? '≥260' : '<260'}</span></td>
    </tr>`).join('');

  const btSampleRows = bt.recentSampleRecords.slice(0, state.labSampleLimit).map((rec) => `
    <tr>
      <td class="mono">${esc(rec.drawDate.slice(5))}</td>
      <td class="mono">${rec.pairA.main.map(pad2).join(' ')}${rec.pairA.zone2 != null ? `|${pad2(rec.pairA.zone2)}` : ''}</td>
      <td class="num">${rec.mainHitsA}·${esc(rec.tierA)}</td>
      <td class="mono">${rec.pairB.main.map(pad2).join(' ')}${rec.pairB.zone2 != null ? `|${pad2(rec.pairB.zone2)}` : ''}</td>
      <td class="num">${rec.mainHitsB}·${esc(rec.tierB)}</td>
      <td><span class="status-chip ${rec.eitherWon ? 'ok' : 'muted'}">${rec.eitherWon ? '中' : '—'}</span></td>
    </tr>`).join('');

  const tr = g.trial;

  container.innerHTML = `
    <div class="section-stack">
      <div class="card">
        <div class="card-subhd">
          <h2>資料核實</h2>
          <span class="conf-text">JS=Py 12組一致</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>彩種</th><th class="num">期數</th><th class="num">核對</th><th class="num">衝突</th><th class="num">缺/調/未</th><th>獎金</th></tr></thead>
            <tbody>${provenanceRows}</tbody>
          </table>
        </div>
      </div>

      <div class="seg-bar">
        ${[0, 1, 2].map((id) => `<button type="button" class="seg-btn ${gid === id ? 'is-active' : ''}" data-action="lab-game" data-game="${id}">${esc(state.lab.games[id].gameName)}</button>`).join('')}
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>36 項研究 (${totalQualifiedAll36}/36)</h2>
          <span class="conf-text">前瞻 n=${g.discovery.forwardSampleN}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>規律</th><th class="num">尾段</th><th class="num">p_raw</th><th class="num">p_adj</th><th class="num">前瞻</th><th>狀態</th></tr></thead>
            <tbody>${ruleRows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>100 期對照與回測</h2>
          <span class="conf-text">法${tr.activeMethod} · ${tr.inProgress.validCount}/${tr.inProgress.targetCount}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>區間</th><th class="num">A 信心指數</th><th class="num">B 信心指數</th><th class="num">任一中 [95%]</th></tr></thead>
            <tbody>
              <tr>
                <td>全回測 ${bt.full.totalRecords}</td>
                <td class="num">${bt.full.groupA.wilson.value?.toFixed(2) ?? '—'}% (${bt.full.groupA.wins})</td>
                <td class="num">${bt.full.groupB.wilson.value?.toFixed(2) ?? '—'}% (${bt.full.groupB.wins})</td>
                <td class="num">${bt.full.either.wins} [${bt.full.either.fairSim.low95},${bt.full.either.fairSim.high95}]</td>
              </tr>
              <tr>
                <td>近20% ${bt.recent.totalRecords}</td>
                <td class="num">${bt.recent.groupA.wilson.value?.toFixed(2) ?? '—'}% (${bt.recent.groupA.wins})</td>
                <td class="num">${bt.recent.groupB.wilson.value?.toFixed(2) ?? '—'}% (${bt.recent.groupB.wins})</td>
                <td class="num">${bt.recent.either.wins} [${bt.recent.either.fairSim.low95},${bt.recent.either.fairSim.high95}]</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>常見現象 (E≥260)</h2>
          <span class="conf-text">連號 ${fmtPct(g.phenomena.consecutive.observedRate, 1)}/${fmtPct(g.phenomena.consecutive.theoreticalRate, 1)}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>現象</th><th class="num">訓練</th><th class="num">R</th><th class="num">驗證</th><th class="num">E</th><th>判定</th></tr></thead>
            <tbody>${phenRows}</tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>近期回測明細</h2>
          <div class="btn-row">
            <button type="button" class="btn-sm ${mid === 0 ? 'is-active' : ''}" data-action="lab-method" data-method="0">法0</button>
            <button type="button" class="btn-sm ${mid === 1 ? 'is-active' : ''}" data-action="lab-method" data-method="1">法1</button>
            ${bt.recentSampleRecords.length > 25 ? `<button type="button" class="btn-sm" data-action="lab-toggle-samples">${state.labSampleLimit >= 60 ? '25期' : '60期'}</button>` : ''}
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>日期</th><th>A組</th><th class="num">A</th><th>B組</th><th class="num">B</th><th>結果</th></tr></thead>
            <tbody>${btSampleRows}</tbody>
          </table>
        </div>
      </div>
    </div>`;
}

// =========================================================================
// 分頁 4：歷史
// =========================================================================
function renderHistoryTab() {
  const container = document.getElementById('panel-history');
  const gid = state.historyGameId;
  const meta = state.data.historyMeta[gid];
  const comp = meta.completeness;

  if (!state.historyCache[gid]) {
    container.innerHTML = '<div class="card"><div class="empty-state">載入中…</div></div>';
    ensureHistoryLoaded(gid)
      .then(() => { if (state.activeTab === 'history' && state.historyGameId === gid) renderHistoryTab(); })
      .catch((err) => {
        container.innerHTML = `<div class="card"><div class="empty-state">失敗：${esc(err.message)}</div></div>`;
      });
    return;
  }
  const allDraws = state.historyCache[gid];

  const q = state.historySearch.trim();
  const filtered = allDraws.filter((d) => {
    if (!q) return true;
    if ((d.period || '').includes(q) || d.drawDate.includes(q)) return true;
    const numQ = Number(q);
    if (Number.isInteger(numQ) && numQ > 0) return d.main.includes(numQ) || d.extra === numQ;
    return false;
  });

  const shown = filtered.slice(0, state.historyLimit);
  const drawRows = shown.map((d) => `
    <tr>
      <td class="mono">${esc(d.drawDate)}${d.isExtraSchedule ? ' <span class="status-chip warn">調</span>' : ''}</td>
      <td><div class="ball-row">${d.main.map((b) => `<span class="ball-static">${pad2(b)}</span>`).join('')}${d.extra != null ? `<span class="zone-divider"></span><span class="ball-static extra">${pad2(d.extra)}</span>` : ''}</div></td>
      <td class="num">${d.sum}</td>
      <td class="num">${d.oddCount}:${d.main.length - d.oddCount}</td>
      <td class="mono">${esc(d.period || '—')}</td>
    </tr>`).join('');

  const sortedBalls = [...meta.ballStats].sort((a, b) => {
    if (state.ballSortBy === 'r30') return (b.r30 - a.r30) || (b.total - a.total) || (a.ball - b.ball);
    if (state.ballSortBy === 'gap') return (b.gap - a.gap) || (a.ball - b.ball);
    return (b.total - a.total) || (a.ball - b.ball);
  });
  const displayBalls = state.ballShowAll ? sortedBalls : sortedBalls.slice(0, 15);
  const ballRows = displayBalls.map((b) => `
    <tr>
      <td class="num"><strong>${pad2(b.ball)}</strong></td>
      <td class="num">${b.total}</td>
      <td class="num">${b.r10}/${b.r30}/${b.r100}</td>
      <td class="num">${b.gap}</td>
      <td class="num">${b.avgGap == null ? '—' : fmtNum(b.avgGap, 1)}</td>
    </tr>`).join('');

  const z2Html = meta.zone2Stats
    ? `<div class="card"><div class="card-subhd"><h2>第二區排行</h2></div><div class="table-wrap"><table><thead><tr><th class="num">球</th><th class="num">總次</th><th class="num">10/30</th><th class="num">遺漏</th><th class="num">均距</th></tr></thead><tbody>${meta.zone2Stats.map((z) => `<tr><td class="num"><strong>${pad2(z.ball)}</strong></td><td class="num">${z.total}</td><td class="num">${z.r10}/${z.r30}</td><td class="num">${z.gap}</td><td class="num">${z.avgGap == null ? '—' : fmtNum(z.avgGap, 1)}</td></tr>`).join('')}</tbody></table></div></div>`
    : '';

  container.innerHTML = `
    <div class="section-stack">
      <div class="seg-bar">
        ${[0, 1, 2].map((id) => `<button type="button" class="seg-btn ${gid === id ? 'is-active' : ''}" data-action="hist-game" data-game="${id}">${esc(state.data.cards[id].gameName)}</button>`).join('')}
      </div>

      <div class="card">
        <div class="compact-meta">
          <span>${esc(comp.firstDate)}～${esc(comp.lastDate)}</span>
          <span>${comp.dedupedCount.toLocaleString('en-US')}期</span>
        </div>
        <div class="filter-bar">
          <input id="history-search-input" type="search" placeholder="搜尋日期 / 期號 / 球號" value="${esc(state.historySearch)}" />
        </div>
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>開獎紀錄 (${shown.length}/${filtered.length})</h2>
          ${shown.length < filtered.length ? `<button type="button" class="btn-sm" data-action="hist-more">+30期</button>` : ''}
        </div>
        ${drawRows
          ? `<div class="table-wrap"><table><thead><tr><th>日期</th><th>獎號</th><th class="num">和</th><th class="num">奇偶</th><th>期號</th></tr></thead><tbody>${drawRows}</tbody></table></div>`
          : '<div class="empty-state">查無紀錄</div>'}
      </div>

      <div class="card">
        <div class="card-subhd">
          <h2>球號排行 (${state.ballShowAll ? meta.ballStats.length : 15})</h2>
          <div class="btn-row">
            <button type="button" class="btn-sm ${state.ballSortBy === 'total' ? 'is-active' : ''}" data-action="ball-sort" data-sort="total">總次</button>
            <button type="button" class="btn-sm ${state.ballSortBy === 'r30' ? 'is-active' : ''}" data-action="ball-sort" data-sort="r30">近30</button>
            <button type="button" class="btn-sm ${state.ballSortBy === 'gap' ? 'is-active' : ''}" data-action="ball-sort" data-sort="gap">遺漏</button>
            <button type="button" class="btn-sm" data-action="ball-toggle-all">${state.ballShowAll ? '15' : '全部'}</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th class="num">球</th><th class="num">總次</th><th class="num">10/30/100</th><th class="num">遺漏</th><th class="num">均距</th></tr></thead>
            <tbody>${ballRows}</tbody>
          </table>
        </div>
      </div>
      ${z2Html}
    </div>`;
}

// =========================================================================
// 事件委派
// =========================================================================
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    state.activeTab = tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const active = b.dataset.tab === tab;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.hidden = p.id !== `panel-${tab}`;
    });
    renderActiveTab();
  });
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'inspect-ball') {
    const gid = Number(btn.dataset.game);
    const zone = btn.dataset.zone;
    const ball = Number(btn.dataset.ball);
    const prev = state.selectedBallByGame[gid];
    state.selectedBallByGame[gid] = prev && prev.zone === zone && prev.ball === ball ? null : { zone, ball };
    renderPicksTab();
  } else if (action === 'close-drawer') {
    state.selectedBallByGame[Number(btn.dataset.game)] = null;
    renderPicksTab();
  } else if (action === 'copy-picks') {
    const gid = Number(btn.dataset.game);
    const c = state.data?.cards?.[gid];
    const lk = c?.formalLock;
    if (lk) {
      const fmtPair = (p) => `${p.main.map(pad2).join(',')}${gid === 0 && p.zone2 != null ? `+${pad2(p.zone2)}` : ''}`;
      const text = `${c.gameName} ${lk.targetPeriod} (${lk.scheduledDate})\nA: ${fmtPair(lk.pairA)}\nB: ${fmtPair(lk.pairB)}`;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
      state.copiedGameId = gid;
      renderPicksTab();
      setTimeout(() => {
        if (state.copiedGameId === gid) {
          state.copiedGameId = null;
          if (state.activeTab === 'picks') renderPicksTab();
        }
      }, 1500);
    }
  } else if (action === 'lab-game') {
    state.labGameId = Number(btn.dataset.game);
    renderLabTab();
  } else if (action === 'lab-method') {
    state.labMethodId = Number(btn.dataset.method);
    renderLabTab();
  } else if (action === 'lab-toggle-samples') {
    state.labSampleLimit = state.labSampleLimit >= 60 ? 25 : 60;
    renderLabTab();
  } else if (action === 'hist-game') {
    state.historyGameId = Number(btn.dataset.game);
    state.historyLimit = 15;
    renderHistoryTab();
  } else if (action === 'hist-more') {
    state.historyLimit += 30;
    renderHistoryTab();
  } else if (action === 'ball-sort') {
    state.ballSortBy = btn.dataset.sort || 'total';
    renderHistoryTab();
  } else if (action === 'ball-toggle-all') {
    state.ballShowAll = !state.ballShowAll;
    renderHistoryTab();
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'wall-game-filter') {
    state.wallFilter.game = e.target.value;
    renderWallTab();
  } else if (e.target.id === 'wall-status-filter') {
    state.wallFilter.status = e.target.value;
    renderWallTab();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'wall-query-input') {
    state.wallFilter.query = e.target.value;
    preserveInputFocus('wall-query-input', renderWallTab);
  } else if (e.target.id === 'history-search-input') {
    state.historySearch = e.target.value;
    state.historyLimit = 15;
    preserveInputFocus('history-search-input', renderHistoryTab);
  }
});

loadInitialData();

let lastSyncAt = Date.now();
function refreshIfNewRelease() {
  if (Date.now() - lastSyncAt < 30000) return;
  lastSyncAt = Date.now();
  fetchJson('manifest.json')
    .then((latest) => {
      if (!state.manifest || latest.releaseId !== state.manifest.releaseId || latest.contentDigest !== state.manifest.contentDigest) {
        loadInitialData();
      }
    })
    .catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshIfNewRelease();
});
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refreshIfNewRelease();
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

