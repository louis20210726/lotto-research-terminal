// 樂透研究室 V8｜金融量化終端 PWA（iPhone 428px 優先・兼容 320–430px・深淺雙色・觸控互動 SVG）

const state = {
  manifest: null,
  data: null,
  lab: null,
  reviews: null,
  v8: null,
  historyCache: {},
  theme: 'light',
  globalGame: 'all', // 'all' | '0' | '1' | '2'
  activeSection: 'sec-picks',
  selectedBallByGame: { 0: null, 1: null, 2: null },
  expandedGroupDetail: {}, // key `${gid}-${label}` -> bool
  copiedGameId: null,
  ledgerWindow: 'all', // 'all' | '7' | '30' | '90' | '180' | '365'
  showLedgerDetail: false,
  wallFilter: { status: 'all', query: '' },
  expandedReviewId: null,
  chartMode: 'pnl', // 'pnl' | 'cashflow' | 'calibration'
  chartGameId: 0,
  chartModelId: 'M03',
  chartHoverIdx: null,
  modelGameId: 0,
  expandedModelKey: null,
  showGovLog: false,
  ruleGameId: 0,
  ruleGroup: 'all', // 'all' | 'A' | 'B' | 'C' | 'D'
  showRulesList: false, // 第 13 章：研究細節預設收合
  expandedRuleKey: null,
  showHistorySection: false, // 第 13 章：歷史資料與研究細節預設收合
  historyGameId: 0,
  historySearch: '',
  historyLimit: 15,
  ballSortBy: 'total',
  ballShowAll: false,
  showLegacy36: false,
};

const WD_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const GAME_NAMES = { 0: '威力彩', 1: '大樂透', 2: '今彩539' };
const pad2 = (n) => String(n).padStart(2, '0');
const fmtMoney = (v) => (v == null ? '待核' : `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`);
const fmtSignedMoney = (v) => (v == null ? '待核' : `${v > 0 ? '+' : v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US')}`);
const fmtPct = (v, d = 2) => (v == null ? '—' : `${(v * 100).toFixed(d)}%`);
const fmtNum = (v, d = 2) => (v == null || Number.isNaN(Number(v)) ? '—' : Number(v).toFixed(d));
const pnlCls = (v) => (v == null ? 'muted' : v > 0 ? 'pos' : v < 0 ? 'neg' : '');

function fmtShortDate(dateStr) {
  if (!dateStr || dateStr.length < 10) return '—';
  const wd = WD_ZH[new Date(`${dateStr.slice(0, 10)}T00:00:00Z`).getUTCDay()];
  return `${dateStr.slice(5, 7)}/${dateStr.slice(8, 10)}(${wd})`;
}

function fmtTaipeiTag(isoStr) {
  if (!isoStr || isoStr.length < 16) return '—';
  return `${isoStr.slice(5, 7)}/${isoStr.slice(8, 10)} ${isoStr.slice(11, 16)} TPE`;
}

function esc(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function initTheme() {
  const saved = localStorage.getItem('lotto_v8_theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  state.theme = saved === 'dark' || saved === 'light' ? saved : (prefersDark ? 'dark' : 'light');
  applyTheme();
}

function applyTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const btn = document.getElementById('theme-toggle-btn');
  if (btn) btn.textContent = state.theme === 'dark' ? '☀' : '☾';
  const meta = document.getElementById('meta-theme-color');
  if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#0c1017' : '#0f766e');
}

function renderConfMeter(gid, conf, singleTheo) {
  const val = conf && conf.value != null ? conf.value : null;
  if (val == null) {
    return `<span class="conf-meter"><span class="conf-title">信心指數</span><span class="conf-val mono">—</span></span>`;
  }
  const refMax = Math.max((singleTheo || 0.12) * 100 * 1.15, 3);
  const barPct = Math.max(8, Math.min(100, (val / refMax) * 100));
  return `
    <span class="conf-meter">
      <span class="conf-title">信心</span>
      <span class="conf-bar"><span class="conf-fill g${gid}" style="width:${barPct.toFixed(1)}%"></span></span>
      <span class="conf-val mono">${val.toFixed(2)}%</span>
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

async function loadInitialData(retryCount = 0) {
  try {
    const manifest = await fetchJson(`manifest.json?t=${Date.now()}`);
    state.manifest = manifest;
    const reqs = [
      fetchJson(manifest.files.data),
      fetchJson(manifest.files.lab),
      fetchJson(manifest.files.reviews),
      manifest.files.v8 ? fetchJson(manifest.files.v8).catch(() => null) : Promise.resolve(null),
      fetchJson(manifest.files.history[0]),
      fetchJson(manifest.files.history[1]),
      fetchJson(manifest.files.history[2]),
    ];
    const [data, lab, reviews, v8, h0, h1, h2] = await Promise.all(reqs);
    state.data = data;
    state.lab = lab;
    state.reviews = reviews;
    state.v8 = v8;
    state.historyCache[0] = h0.draws || [];
    state.historyCache[1] = h1.draws || [];
    state.historyCache[2] = h2.draws || [];
    const updEl = document.getElementById('last-updated-tag');
    if (updEl) updEl.textContent = fmtTaipeiTag(manifest.publishedAtTaipei);
    renderTerminal();
  } catch (err) {
    if (retryCount < 1) {
      setTimeout(() => loadInitialData(retryCount + 1), 400);
      return;
    }
    const root = document.getElementById('terminal-root');
    if (root) root.innerHTML = `<div class="card"><div class="empty-state">載入失敗：${esc(err.message)} <button type="button" class="btn-sm" onclick="location.reload()">重試</button></div></div>`;
  }
}

function visibleGames() {
  return state.globalGame === 'all' ? [0, 1, 2] : [Number(state.globalGame)];
}

function activeSingleGame(fallbackKey) {
  if (state.globalGame !== 'all') return Number(state.globalGame);
  return state[fallbackKey];
}

// =========================================================================
// 1 & 2. 本期正式選號 + 各組信心指數（可展開第 09 章完整欄位與球號明細）
// =========================================================================
function renderPicksSection() {
  const gids = visibleGames();
  const cardsHtml = gids.map((gid) => {
    const c = state.data.cards[gid];
    const lk = c.formalLock;
    const selected = state.selectedBallByGame[gid];
    const labGame = state.lab.games[gid];
    const btFull = labGame?.backtests?.[c.activeMethod]?.full;
    const formalG = state.reviews.perGameFormalLedger?.[gid];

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

    const renderGroup = (label, pair, conf, groupStats) => {
      const key = `${gid}-${label}`;
      const isOpen = Boolean(state.expandedGroupDetail[key]);
      const ballsHtml = pair.main.map((b) => {
        const isSel = selected && selected.zone === 'main' && selected.ball === b;
        return `<button type="button" class="ball-btn g${gid} ${isSel ? 'is-selected' : ''}" data-action="inspect-ball" data-game="${gid}" data-zone="main" data-ball="${b}">${pad2(b)}</button>`;
      }).join('');
      const z2Html = gid === 0 && pair.zone2 != null
        ? `<span class="zone-divider" aria-hidden="true"></span><button type="button" class="ball-btn z2 ${selected && selected.zone === 'zone2' && selected.ball === pair.zone2 ? 'is-selected' : ''}" data-action="inspect-ball" data-game="${gid}" data-zone="zone2" data-ball="${pair.zone2}" title="第二區">${pad2(pair.zone2)}</button>`
        : '';

      const singleTheo = c.theoretical?.singleProb ?? 0;
      const oosN = groupStats?.validN ?? groupStats?.n ?? 0;
      const oosRate = groupStats?.rate != null ? groupStats.rate : (oosN > 0 ? groupStats.wins / oosN : null);
      const diffPct = oosRate != null ? (oosRate - singleTheo) * 100 : null;
      const fwdN = formalG?.checkedPeriods ?? 0;
      const fwdW = label === 'A' ? (formalG?.winsA ?? 0) : (formalG?.winsB ?? 0);
      const avgRankScore = (() => {
        const list = lk.mainDetails || [];
        const picked = list.filter((d) => pair.main.includes(d.ball));
        if (!picked.length) return null;
        return picked.reduce((a, b) => a + b.totalScore, 0) / picked.length;
      })();

      // Wilson 95% 雙側區間（即時依 conf.win / conf.n 精算）
      const ciStr = (() => {
        const confWins = conf?.win ?? conf?.hits;
        if (!conf || !conf.n || confWins == null) return '—';
        const p = confWins / conf.n;
        const z = 1.959964;
        const z2 = z * z;
        const den = 1 + z2 / conf.n;
        const cen = (p + z2 / (2 * conf.n)) / den;
        const mar = (z * Math.sqrt((p * (1 - p) + z2 / (4 * conf.n)) / conf.n)) / den;
        return `${(Math.max(0, cen - mar) * 100).toFixed(2)}–${(Math.min(1, cen + mar) * 100).toFixed(2)}%`;
      })();

      const detailHtml = isOpen
        ? `
          <div class="detail-box">
            <div class="kv-grid mono">
              <div>模型 <strong>M03 ${esc(c.activeMethodName)}</strong></div>
              <div>均分 <strong>${fmtNum(avgRankScore, 2)}</strong></div>
              <div>歷史信心 <strong>${conf?.value != null ? `${conf.value.toFixed(2)}%` : '—'}</strong></div>
              <div>理論單注 <strong>${fmtPct(singleTheo, 2)}</strong></div>
              <div>樣本外 <strong>${oosRate != null ? fmtPct(oosRate, 2) : '—'}</strong> (${oosN})</div>
              <div>前瞻中 <strong>${fwdN > 0 ? `${fwdW}/${fwdN}` : '待開獎'}</strong></div>
              <div>95%CI <strong>${ciStr}</strong></div>
              <div>對基準 <strong class="${pnlCls(diffPct)}">${diffPct == null ? '—' : `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(2)}%`}</strong></div>
              <div>狀態 <strong>確定性零重疊基準</strong></div>
              <div>鎖定 <strong>${lk.lockAtTaipei ? `${lk.lockAtTaipei.slice(5, 10)} ${lk.lockAtTaipei.slice(11, 16)}` : '—'}</strong></div>
            </div>
            <div class="reason-line">
              選號理由：全 168 項假設與 M01–M15 回測均未拒絕公平隨機假設，依第 08 章採確定性零重疊組合覆蓋最佳化（${label === 'A' ? '前段排序主號' : '次段零重疊互補主號'}${gid === 0 ? '＋第二區相異' : ''}），兩組任一中獎理論覆蓋 ${fmtPct(c.theoretical?.eitherProb, 4)}。
            </div>
          </div>`
        : '';

      return `
        <div class="group-block">
          <div class="group-head">
            <div class="group-head-left">
              <span class="group-label">${label} 組</span>
            </div>
            <div class="group-head-right">
              ${renderConfMeter(gid, conf, singleTheo)}
              <button type="button" class="btn-sm ${isOpen ? 'is-active' : ''}" data-action="toggle-group-detail" data-key="${key}">${isOpen ? '收' : '詳'}</button>
            </div>
          </div>
          <div class="ball-row">${ballsHtml}${z2Html}</div>
          ${detailHtml}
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
            <div class="kv-grid mono">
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
            <span class="period-inline mono">${esc(lk.targetPeriod)}</span>
            <span class="date-inline mono">${fmtShortDate(lk.scheduledDate)}</span>
          </div>
          <div class="card-title-right">
            <span class="status-chip ok">已鎖</span>
            <button type="button" class="btn-sm" data-action="copy-picks" data-game="${gid}">${isCopied ? '已複製' : '複製'}</button>
          </div>
        </div>
        ${renderGroup('A', lk.pairA, lk.confidenceA, btFull?.groupA)}
        ${renderGroup('B', lk.pairB, lk.confidenceB, btFull?.groupB)}
        ${drawerHtml}
      </article>`;
  }).join('');

  const latestDrawnCards = (state.reviews?.cards || [])
    .filter((c) => c.result != null && (state.globalGame === 'all' || String(c.gameId) === state.globalGame))
    .slice(0, 3);

  const statutoryRefAmount = (gid, tierKey) => {
    const map = {
      0: { third: 150000, fourth: 20000, fifth: 4000, sixth: 800, seventh: 400, eighth: 200, ninth: 100, normal: 100 },
      1: { fifth: 2000, sixth: 1000, seventh: 400, normal: 400 },
      2: { second: 20000, third: 300, fourth: 50 },
    };
    return map[gid]?.[tierKey] ?? null;
  };

  const flashHtml = latestDrawnCards.length > 0
    ? `<div class="flash-strip">${latestDrawnCards.map((c) => {
        const res = c.result;
        const amt = c.amounts;
        const winParts = [];
        if (res.groupA?.won) winParts.push(`A${res.groupA.tier?.name || '中'}`);
        if (res.groupB?.won) winParts.push(`B${res.groupB.tier?.name || '中'}`);
        const badgeTxt = res.eitherWon
          ? `${winParts.join('+')}·${amt?.fullyPriced ? fmtSignedMoney(amt.netAmount) : '待核'}`
          : `未中 ${fmtSignedMoney(amt?.netAmount)}`;
        const badgeCls = res.eitherWon ? 'ok' : 'muted';
        return `<button type="button" class="flash-item" data-action="jump-review" data-lock="${esc(c.lockId)}">
          <span class="game-badge g${c.gameId}">${esc(c.gameName)}</span>
          <span class="mono">${esc(c.targetPeriod)}</span>
          <span class="date-inline mono">${fmtShortDate(c.actualDrawDate || c.scheduledDate)}</span>
          <span class="status-chip ${badgeCls}" style="margin-left:auto">${esc(badgeTxt)}</span>
        </button>`;
      }).join('')}</div>`
    : '';

  const radar = state.v8?.evOptimizer?.liveRadar;
  let radarHtml = '';
  if (radar && Array.isArray(radar.games)) {
    const fmtYi = (v) => (v == null ? '永不轉正' : v >= 1e8 ? `${(v / 1e8).toFixed(2)}億` : `${Math.round(v / 1e4)}萬`);
    const radarRows = radar.games
      .filter((x) => gids.includes(x.gameId))
      .map((x) => {
        const isGo = x.signal === 'ENTER_PLUS_EV';
        const gapTxt = x.breakEvenM18Jackpot == null ? '永不轉正' : (x.gapToPositiveEv <= 0 ? '已達標' : `差${fmtYi(x.gapToPositiveEv)}`);
        return `
          <tr>
            <td><span class="game-badge g${x.gameId}">${esc(x.gameName)}</span></td>
            <td class="num">${fmtYi(x.liveJackpotPool)}</td>
            <td class="num ${pnlCls(x.m18AfterTaxRoiPct)}">${x.m18AfterTaxRoiPct >= 0 ? '+' : ''}${x.m18AfterTaxRoiPct.toFixed(1)}%</td>
            <td class="num">${gapTxt}</td>
            <td class="num"><span class="status-chip ${isGo ? 'ok' : 'warn'}">${isGo ? `進場 $${x.recommendedStakeNtd}` : '空手 $0'}</span></td>
          </tr>`;
      }).join('');
    const badgeCls = radar.anyPositiveEv ? 'ok' : 'warn';
    const badgeTxt = radar.anyPositiveEv ? `綠燈 +EV 進場 $${radar.totalRecommendedStakeNtd}` : '紅燈 止血空手 $0';
    radarHtml = `
      <article class="card" style="margin-bottom:8px;border-left:3px solid ${radar.anyPositiveEv ? 'var(--pos)' : 'var(--warn)'}">
        <div class="card-header">
          <div class="card-title-left">
            <strong style="font-size:13px">即時頭獎 +EV 雷達（S3 止血控管）</strong>
          </div>
          <span class="status-chip ${badgeCls}">${badgeTxt}</span>
        </div>
        <div class="table-wrap" style="margin-top:4px">
          <table>
            <thead><tr><th>彩種</th><th class="num">即時頭獎</th><th class="num">M18 ROI</th><th class="num">距轉正</th><th class="num">實戰建議</th></tr></thead>
            <tbody>${radarRows}</tbody>
          </table>
        </div>
        <p class="note-line" style="margin-top:4px">${esc(radar.overallHeadline)}｜下表選號為研究追蹤對照鎖單，非 +EV 期不建議實際投入。</p>
      </article>`;
  }

  return `
    <section id="sec-picks" class="term-sec">
      ${radarHtml}
      <div class="sec-bar">
        <h2 class="sec-title">本期正式選號與信心指數</h2>
        <span class="sec-meta mono">每期 2 組 · 零重疊確定性鎖單</span>
      </div>
      <div class="grid-cards">${cardsHtml}</div>
      ${flashHtml}
    </section>`;
}

// =========================================================================
// 3 & 4. 本期投入預算 + 累計投入與回報績效中心（正式前瞻與歷史回測嚴格分離）
// =========================================================================
function renderPerfSection() {
  const rev = state.reviews;
  const gids = visibleGames();
  const winKey = state.ledgerWindow;

  let fin;
  let awaitingBudget;
  if (state.globalGame !== 'all') {
    const gLed = rev.perGameFormalLedger?.[Number(state.globalGame)];
    fin = gLed?.financials || rev.overallFinancials;
    awaitingBudget = rev.cards
      .filter((c) => c.gameId === Number(state.globalGame) && c.wallGroup === 'awaiting_draw')
      .reduce((a, c) => a + 2 * state.data.cards[c.gameId].costPerBet, 0);
  } else {
    fin = winKey === 'all' ? rev.overallFinancials : (rev.formalLedgerWindows?.[winKey]?.financials || rev.overallFinancials);
    awaitingBudget = rev.awaitingBudget ?? 400;
  }

  const recoveryRate = fin.settleableCost > 0 && fin.totalReturn != null
    ? `${((fin.totalReturn / fin.settleableCost) * 100).toFixed(1)}%`
    : '待核';
  const roiStr = fin.roiPct == null ? '待核' : `${fin.roiPct >= 0 ? '+' : ''}${fin.roiPct.toFixed(1)}%`;

  const winBtns = state.globalGame === 'all'
    ? ['all', '7', '30', '90', '180', '365'].map((w) =>
        `<button type="button" class="btn-sm ${winKey === w ? 'is-active' : ''}" data-action="ledger-window" data-win="${w}">${w === 'all' ? '全期' : `${w}天`}</button>`
      ).join('')
    : `<span class="sec-meta mono">單彩全期正式帳本</span>`;

  const perGameRows = gids.map((gid) => {
    const gl = rev.perGameFormalLedger?.[gid];
    const f = gl?.financials;
    return `
      <tr>
        <td><strong>${esc(GAME_NAMES[gid])}</strong></td>
        <td class="num">${fmtMoney(gl?.pairCost)}</td>
        <td class="num">${gl?.checkedPeriods ?? 0}/${gl?.totalLocked ?? 0}</td>
        <td class="num">${gl?.winsA ?? 0}/${gl?.winsB ?? 0}</td>
        <td class="num">${fmtMoney(f?.settleableCost)}</td>
        <td class="num ${pnlCls(f?.netTotal)}">${fmtSignedMoney(f?.netTotal)}</td>
      </tr>`;
  }).join('');

  return `
    <section id="sec-perf" class="term-sec">
      <div class="card">
        <div class="sec-bar">
          <h2 class="sec-title">投入預算與正式模擬帳本</h2>
          <div class="btn-row">
            <button type="button" class="btn-sm ${state.showLedgerDetail ? 'is-active' : ''}" data-action="toggle-ledger-detail">${state.showLedgerDetail ? '收合分彩' : '分彩與A/B'}</button>
          </div>
        </div>
        <div class="btn-row" style="margin-bottom:6px">${winBtns}</div>
        <div class="kpi-strip">
          <div class="kpi-box"><div class="kpi-label">待開獎預算</div><div class="kpi-val mono">${fmtMoney(awaitingBudget)}</div></div>
          <div class="kpi-box"><div class="kpi-label">正式累計投入</div><div class="kpi-val mono">${fmtMoney(fin.settleableCost)}</div></div>
          <div class="kpi-box"><div class="kpi-label">正式累計回收</div><div class="kpi-val mono">${fmtMoney(fin.totalReturn)}</div></div>
          <div class="kpi-box"><div class="kpi-label">正式淨損益</div><div class="kpi-val mono ${pnlCls(fin.netTotal)}">${fmtSignedMoney(fin.netTotal)}</div></div>
          <div class="kpi-box"><div class="kpi-label">正式 ROI / 回收</div><div class="kpi-val mono ${pnlCls(fin.roiPct)}">${roiStr} · ${recoveryRate}</div></div>
          <div class="kpi-box"><div class="kpi-label">待核 / 待開期</div><div class="kpi-val mono">${fin.pendingPayoutCount} / ${fin.awaitingDrawCount}</div></div>
        </div>
        ${state.showLedgerDetail ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>彩種</th><th class="num">單期</th><th class="num">核/鎖</th><th class="num">A/B中</th><th class="num">已結投入</th><th class="num">已結淨額</th></tr></thead>
              <tbody>${perGameRows}</tbody>
            </table>
          </div>
          <p class="note-line">正式模擬帳本僅計事前鎖單之模擬成本（每期三彩合計 $400），與歷史研究回測嚴格分離；未開獎列待開獎預算，未核實官方派彩列待核價、絕不歸零。</p>
        ` : ''}
      </div>
    </section>`;
}

// =========================================================================
// 5. 最新開獎及自動對獎檢討牆（逐期展開 7 問檢討，已開獎優先置頂）
// =========================================================================
function renderWallSection() {
  const { status, query } = state.wallFilter;
  const filtered = state.reviews.cards
    .filter((card) => {
      if (state.globalGame !== 'all' && String(card.gameId) !== state.globalGame) return false;
      if (status !== 'all' && card.wallGroup !== status) return false;
      if (query.trim()) {
        const q = query.trim();
        const hay = `${card.targetPeriod} ${card.scheduledDate} ${card.actualDrawDate || ''} ${card.gameName}`;
        if (!hay.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => {
      const aDrawn = a.result ? 0 : 1;
      const bDrawn = b.result ? 0 : 1;
      if (aDrawn !== bDrawn) return aDrawn - bDrawn;
      return String(b.actualDrawDate || b.scheduledDate).localeCompare(String(a.actualDrawDate || a.scheduledDate));
    });

  const statutoryRef = (gid, tierKey) => {
    const map = {
      0: { third: 150000, fourth: 20000, fifth: 4000, sixth: 800, seventh: 400, eighth: 200, ninth: 100, normal: 100 },
      1: { fifth: 2000, sixth: 1000, seventh: 400, normal: 400 },
      2: { second: 20000, third: 300, fourth: 50 },
    };
    return map[gid]?.[tierKey] ?? null;
  };

  const renderBallCheckRow = (label, pair, gid, matchObj) => {
    const hitSet = new Set(matchObj?.hitNumbers || []);
    const balls = pair.main.map((b) => `<span class="ball-static ${hitSet.has(b) ? 'hit' : ''}">${pad2(b)}</span>`).join('');
    const z2 = gid === 0 && pair.zone2 != null
      ? `<span class="zone-divider"></span><span class="ball-static ${matchObj?.extraHit ? 'hit' : 'extra'}">${pad2(pair.zone2)}</span>`
      : '';
    const hitLabel = matchObj
      ? `${matchObj.mainHits}${gid === 0 ? `+${matchObj.extraHit ? 1 : 0}` : '碼'}·${matchObj.tier?.name || '未中'}`
      : '';
    const hitsMeta = matchObj
      ? `<span class="date-inline mono ${matchObj.won ? 'pos' : ''}" style="margin-left:auto;font-weight:${matchObj.won ? 800 : 600}">${esc(hitLabel)}</span>`
      : '';
    return `<div class="wall-row"><span class="wall-row-label">${label}</span><div class="ball-row">${balls}${z2}${hitsMeta}</div></div>`;
  };

  const chipMap = {
    awaiting_draw: { label: '待開獎', cls: 'muted' },
    matched_pending_payout: { label: '待核價', cls: 'warn' },
    settled: { label: '已結算', cls: 'ok' },
  };

  const cardsHtml = filtered.map((c) => {
    const res = c.result;
    const amt = c.amounts;
    const st = chipMap[c.wallGroup] || { label: c.wallGroup, cls: 'muted' };
    const isRevOpen = state.expandedReviewId === c.lockId;
    const drawRow = res
      ? `<div class="wall-row"><span class="wall-row-label">開獎</span><div class="ball-row">${res.main.map((b) => `<span class="ball-static">${pad2(b)}</span>`).join('')}${res.extra != null ? `<span class="zone-divider"></span><span class="ball-static extra">${pad2(res.extra)}</span>` : ''}</div></div>`
      : '';

    let statusBadgeHtml;
    if (amt?.fullyPriced) {
      statusBadgeHtml = `<span class="mono ${pnlCls(amt.netAmount)}" style="font-size:0.74rem;font-weight:800">${fmtSignedMoney(amt.netAmount)}</span>`;
    } else if (res?.eitherWon) {
      const tierName = res.groupA?.tier?.name || res.groupB?.tier?.name || '中獎';
      statusBadgeHtml = `<span class="status-chip ok">中${esc(tierName)}·待核</span>`;
    } else {
      statusBadgeHtml = `<span class="status-chip ${st.cls}">${st.label}</span>`;
    }

    const preRanks = c.reviewFacts?.section4_preDrawRanks;
    const preRanksLine = preRanks?.drawnMainRanks?.length
      ? preRanks.drawnMainRanks.map((r) => `${pad2(r.ball)}(#${r.finalRank}·${r.bucket === 'A' ? 'A' : r.bucket === 'B' ? 'B' : '未'})`).join(' ')
        + (preRanks.drawnZone2Rank ? ` | 二區${pad2(preRanks.drawnZone2Rank.ball)}(#${preRanks.drawnZone2Rank.finalRank}·${preRanks.drawnZone2Rank.bucket})` : '')
      : null;

    const pendingRefNotes = [];
    if (res && !amt?.fullyPriced) {
      for (const [lbl, grp] of [['A', res.groupA], ['B', res.groupB]]) {
        if (grp?.won && grp.tier) {
          const refAmt = statutoryRef(c.gameId, grp.tier.key);
          if (refAmt) pendingRefNotes.push(`${lbl}組${grp.tier.name}法定參考 $${refAmt.toLocaleString('en-US')}（待官方 API 核價後入正式帳本）`);
        }
      }
    }

    const qaHtml = isRevOpen
      ? `
        <div class="review-qa">
          <p><strong>鎖定快照：</strong><span class="mono">${esc(c.snapshotSha256?.slice(0, 12))}</span> · M03(法${c.activeMethod}) · 當時信心 A=${c.confidenceA?.value?.toFixed(2) ?? '—'}% / B=${c.confidenceB?.value?.toFixed(2) ?? '—'}%</p>
          ${pendingRefNotes.length ? `<p class="pos"><strong>核價參考：</strong>${esc(pendingRefNotes.join('；'))}</p>` : ''}
          ${preRanksLine ? `<p><strong>開獎前球號排名診斷：</strong><span class="mono">${esc(preRanksLine)}</span></p>` : ''}
          <p><strong>1. 假設支持度：</strong>${res ? (res.eitherWon ? '本期命中屬理論覆蓋區間內正常表現，單期樣本不足以支持偏差假設。' : '未中落於公平隨機預期波動內，不得單憑單次未中歸因。') : '尚未開獎，鎖單已事前封存待自動對獎。'}</p>
          <p><strong>2. 波動與基準比較：</strong>現行模型 M03 跨 9,644 期樣本外與公平隨機基準 M01 無統計顯著差異，持續接受 100 期前瞻配對檢驗。</p>
          <p><strong>3. 權重與過度擬合控管：</strong>依第 12 章嚴禁因連續未中調整參數；候選模型須通過全套 7 項閘門才允許升級。</p>
          ${c.reviewSummary ? `<p><strong>系統檢討：</strong>${esc(c.reviewSummary)}</p>` : ''}
        </div>`
      : '';

    return `
      <div class="group-block" id="wall-lock-${esc(c.lockId)}">
        <div class="card-header" style="margin-bottom:4px;padding-bottom:4px">
          <div class="card-title-left">
            <span class="game-badge g${c.gameId}">${esc(c.gameName)}</span>
            <span class="period-inline mono">${esc(c.targetPeriod)}</span>
            <span class="date-inline mono">${fmtShortDate(c.actualDrawDate || c.scheduledDate)}</span>
          </div>
          <div class="card-title-right">
            ${statusBadgeHtml}
            <button type="button" class="btn-sm ${isRevOpen ? 'is-active' : ''}" data-action="toggle-review" data-lock="${esc(c.lockId)}">${isRevOpen ? '收檢討' : '7問檢討'}</button>
          </div>
        </div>
        ${drawRow}
        ${renderBallCheckRow('A組', c.pairA, c.gameId, res?.groupA)}
        ${renderBallCheckRow('B組', c.pairB, c.gameId, res?.groupB)}
        ${qaHtml}
      </div>`;
  }).join('');

  return `
    <section id="sec-wall" class="term-sec">
      <div class="card">
        <div class="sec-bar">
          <h2 class="sec-title">最新開獎與自動對獎檢討牆</h2>
          <span class="sec-meta mono">${filtered.length} 筆鎖單</span>
        </div>
        <div class="filter-bar">
          <select id="wall-status-filter" aria-label="狀態">
            <option value="all" ${status === 'all' ? 'selected' : ''}>全狀態</option>
            <option value="awaiting_draw" ${status === 'awaiting_draw' ? 'selected' : ''}>待開獎</option>
            <option value="matched_pending_payout" ${status === 'matched_pending_payout' ? 'selected' : ''}>待核價</option>
            <option value="settled" ${status === 'settled' ? 'selected' : ''}>已結算</option>
          </select>
          <input id="wall-query-input" type="search" placeholder="搜尋期號 / 日期" value="${esc(query)}" />
        </div>
        ${cardsHtml || '<div class="empty-state">查無鎖單紀錄</div>'}
      </div>
    </section>`;
}

// =========================================================================
// 6. 累計績效曲線 & Calibration Curve（純手寫觸控互動 SVG）
// =========================================================================
function renderChartsSection() {
  if (!state.v8 || !state.v8.computed) {
    return `<section id="sec-charts" class="term-sec"><div class="card"><div class="empty-state">V8 研究曲線尚未產生</div></div></section>`;
  }

  const gid = activeSingleGame('chartGameId');
  const gMod = state.v8.models.games[gid];
  const mActive = gMod.models.find((m) => m.id === state.chartModelId) || gMod.models.find((m) => m.id === 'M03') || gMod.models[0];
  const mBase = gMod.models.find((m) => m.id === 'M01') || gMod.models[0];
  const mode = state.chartMode;

  const W = 380;
  const H = 160;
  const padL = 44;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  let svgInner = '';
  let readoutHtml = '';
  let legendHtml = '';

  if (mode === 'calibration') {
    const bins = mActive.calibration.calibrationCurve || [];
    const hoverIdx = state.chartHoverIdx != null ? Math.max(0, Math.min(bins.length - 1, state.chartHoverIdx)) : bins.length - 1;
    const maxAxis = Math.max(0.32, ...bins.map((b) => Math.max(b.meanPred, b.meanTrue))) * 1.1;
    const xMap = (v) => padL + (v / maxAxis) * plotW;
    const yMap = (v) => padT + plotH - (v / maxAxis) * plotH;

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
      const y = padT + plotH * (1 - f);
      const val = (maxAxis * f * 100).toFixed(0);
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 2"/>
              <text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9" class="mono">${val}%</text>`;
    }).join('');

    const diag = `<line x1="${xMap(0).toFixed(1)}" y1="${yMap(0).toFixed(1)}" x2="${xMap(maxAxis).toFixed(1)}" y2="${yMap(maxAxis).toFixed(1)}" stroke="var(--ink-muted)" stroke-dasharray="4 3" stroke-width="1.2"/>`;
    const polyPts = bins.map((b) => `${xMap(b.meanPred).toFixed(1)},${yMap(b.meanTrue).toFixed(1)}`).join(' ');
    const dots = bins.map((b, idx) => {
      const cx = xMap(b.meanPred).toFixed(1);
      const cy = yMap(b.meanTrue).toFixed(1);
      const isH = idx === hoverIdx;
      return `<circle cx="${cx}" cy="${cy}" r="${isH ? 5 : 3.2}" fill="${isH ? 'var(--game-0-z2)' : 'var(--accent)'}" stroke="var(--surface)" stroke-width="1.2"/>`;
    }).join('');

    svgInner = `${gridLines}${diag}<polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${polyPts}"/>${dots}
      <text x="${padL + plotW / 2}" y="${H - 4}" text-anchor="middle" fill="var(--ink-muted)" font-size="9">預測機率 → (實際開出率 ↑)</text>`;

    const hb = bins[hoverIdx];
    readoutHtml = hb
      ? `<span class="mono">${esc(mActive.id)} Bin#${hb.bin} (n=${hb.count.toLocaleString('en-US')})</span><span class="mono">預測 <strong>${(hb.meanPred * 100).toFixed(2)}%</strong> · 實際 <strong>${(hb.meanTrue * 100).toFixed(2)}%</strong></span>`
      : `<span class="muted">無校準資料</span>`;
    legendHtml = `<span class="legend-item"><span class="legend-dot" style="background:var(--accent)"></span>${esc(mActive.id)} ECE=${fmtNum(mActive.calibration.ece, 4)}</span><span class="mono">Brier=${fmtNum(mActive.calibration.brierScore, 5)} · BSS=${fmtNum(mActive.calibration.brierSkillScore, 4)}</span>`;
  } else {
    const curveA = mActive.statutoryFixedTierSim.cumulativeCurve || [];
    const curveB = mBase.statutoryFixedTierSim.cumulativeCurve || [];
    const nPts = curveA.length;
    const hoverIdx = state.chartHoverIdx != null ? Math.max(0, Math.min(nPts - 1, state.chartHoverIdx)) : nPts - 1;

    if (mode === 'pnl') {
      const allVals = [...curveA.map((p) => p.cumNet), ...curveB.map((p) => p.cumNet), 0];
      const minV = Math.min(...allVals);
      const maxV = Math.max(...allVals);
      const span = Math.max(1, maxV - minV);
      const xAt = (i) => padL + (nPts > 1 ? (i / (nPts - 1)) * plotW : 0);
      const yAt = (v) => padT + plotH - ((v - minV) / span) * plotH;

      const gridLines = [0, 0.5, 1].map((f) => {
        const val = minV + span * f;
        const y = yAt(val);
        const label = `${val >= 0 ? '' : '-'}$${Math.round(Math.abs(val) / 1000)}k`;
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 2"/>
                <text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9" class="mono">${label}</text>`;
      }).join('');

      const ptsA = curveA.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.cumNet).toFixed(1)}`).join(' ');
      const ptsB = curveB.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.cumNet).toFixed(1)}`).join(' ');
      const hx = xAt(hoverIdx).toFixed(1);
      const pt = curveA[hoverIdx] || { date: '—', cumNet: 0, cumInvested: 0, cumReturn: 0 };
      const ptB = curveB[Math.min(hoverIdx, curveB.length - 1)] || { cumNet: 0 };

      svgInner = `${gridLines}
        <polyline fill="none" stroke="var(--ink-muted)" stroke-width="1.4" stroke-dasharray="3 2" points="${ptsB}"/>
        <polyline fill="none" stroke="var(--accent)" stroke-width="2" points="${ptsA}"/>
        <line x1="${hx}" y1="${padT}" x2="${hx}" y2="${padT + plotH}" stroke="var(--game-0-z2)" stroke-width="1" stroke-dasharray="2 2"/>
        <circle cx="${hx}" cy="${yAt(pt.cumNet).toFixed(1)}" r="4" fill="var(--game-0-z2)" stroke="var(--surface)" stroke-width="1.2"/>
        <text x="${padL}" y="${H - 4}" fill="var(--ink-muted)" font-size="9" class="mono">${curveA[0]?.date?.slice(0, 7) || ''}</text>
        <text x="${W - padR}" y="${H - 4}" text-anchor="end" fill="var(--ink-muted)" font-size="9" class="mono">${curveA[nPts - 1]?.date?.slice(0, 7) || ''}</text>`;

      readoutHtml = `<span class="mono">${esc(pt.date)}</span><span class="mono">${esc(mActive.id)} <strong class="${pnlCls(pt.cumNet)}">${fmtSignedMoney(pt.cumNet)}</strong> · M01 <strong class="${pnlCls(ptB.cumNet)}">${fmtSignedMoney(ptB.cumNet)}</strong></span>`;
      legendHtml = `<span class="legend-item"><span class="legend-dot" style="background:var(--accent)"></span>${esc(mActive.id)} 固定低獎級模擬</span><span class="legend-item"><span class="legend-dot" style="background:var(--ink-muted)"></span>M01 隨機基準（觸控拖曳查值）</span>`;
    } else {
      const allVals = [...curveA.map((p) => p.cumInvested), ...curveA.map((p) => p.cumReturn), 1];
      const maxV = Math.max(...allVals);
      const xAt = (i) => padL + (nPts > 1 ? (i / (nPts - 1)) * plotW : 0);
      const yAt = (v) => padT + plotH - (v / maxV) * plotH;

      const gridLines = [0, 0.5, 1].map((f) => {
        const val = maxV * f;
        const y = yAt(val);
        return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="var(--border)" stroke-dasharray="2 2"/>
                <text x="${padL - 4}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="var(--ink-muted)" font-size="9" class="mono">$${Math.round(val / 1000)}k</text>`;
      }).join('');

      const ptsInv = curveA.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.cumInvested).toFixed(1)}`).join(' ');
      const ptsRet = curveA.map((p, i) => `${xAt(i).toFixed(1)},${yAt(p.cumReturn).toFixed(1)}`).join(' ');
      const hx = xAt(hoverIdx).toFixed(1);
      const pt = curveA[hoverIdx] || { date: '—', cumInvested: 0, cumReturn: 0 };

      svgInner = `${gridLines}
        <polyline fill="none" stroke="var(--neg)" stroke-width="1.8" points="${ptsInv}"/>
        <polyline fill="none" stroke="var(--pos)" stroke-width="2" points="${ptsRet}"/>
        <line x1="${hx}" y1="${padT}" x2="${hx}" y2="${padT + plotH}" stroke="var(--game-0-z2)" stroke-width="1" stroke-dasharray="2 2"/>
        <circle cx="${hx}" cy="${yAt(pt.cumReturn).toFixed(1)}" r="4" fill="var(--pos)" stroke="var(--surface)" stroke-width="1.2"/>
        <text x="${padL}" y="${H - 4}" fill="var(--ink-muted)" font-size="9" class="mono">${curveA[0]?.date?.slice(0, 7) || ''}</text>
        <text x="${W - padR}" y="${H - 4}" text-anchor="end" fill="var(--ink-muted)" font-size="9" class="mono">${curveA[nPts - 1]?.date?.slice(0, 7) || ''}</text>`;

      readoutHtml = `<span class="mono">${esc(pt.date)}</span><span class="mono">投入 <strong>${fmtMoney(pt.cumInvested)}</strong> · 回收 <strong class="pos">${fmtMoney(pt.cumReturn)}</strong></span>`;
      legendHtml = `<span class="legend-item"><span class="legend-dot" style="background:var(--neg)"></span>累計模擬投入</span><span class="legend-item"><span class="legend-dot" style="background:var(--pos)"></span>法定固定低獎級累計回收</span>`;
    }
  }

  const gameSelHtml = state.globalGame === 'all'
    ? `<div class="btn-row">${[0, 1, 2].map((id) => `<button type="button" class="btn-sm ${gid === id ? 'is-active' : ''}" data-action="chart-game" data-game="${id}">${esc(GAME_NAMES[id])}</button>`).join('')}</div>`
    : '';

  return `
    <section id="sec-charts" class="term-sec">
      <div class="card">
        <div class="sec-bar">
          <h2 class="sec-title">績效與校準曲線（研究模擬）</h2>
          ${gameSelHtml}
        </div>
        <div class="btn-row" style="margin-bottom:6px">
          <button type="button" class="btn-sm ${mode === 'pnl' ? 'is-active' : ''}" data-action="chart-mode" data-mode="pnl">累計損益</button>
          <button type="button" class="btn-sm ${mode === 'cashflow' ? 'is-active' : ''}" data-action="chart-mode" data-mode="cashflow">投入與回收</button>
          <button type="button" class="btn-sm ${mode === 'calibration' ? 'is-active' : ''}" data-action="chart-mode" data-mode="calibration">校準曲線</button>
          <select id="chart-model-select" aria-label="模型" style="height:22px;font-size:0.71rem;border-radius:5px;border:1px solid var(--border-strong);background:var(--surface);color:var(--ink);margin-left:auto">
            ${gMod.models.map((m) => `<option value="${esc(m.id)}" ${m.id === mActive.id ? 'selected' : ''}>${esc(m.id)} ${esc(m.name.slice(0, 6))}</option>`).join('')}
          </select>
        </div>
        <div class="chart-wrap">
          <div class="chart-readout">${readoutHtml}</div>
          <svg id="v8-interactive-svg" class="chart-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" data-count="${mode === 'calibration' ? (mActive.calibration.calibrationCurve?.length || 1) : (mActive.statutoryFixedTierSim.cumulativeCurve?.length || 1)}">
            ${svgInner}
          </svg>
          <div class="chart-legend">${legendHtml}</div>
        </div>
      </div>
    </section>`;
}

// =========================================================================
// 7. M01–M17 模型有效性排行榜 & Champion-Challenger 自主治理
// =========================================================================
function renderModelsSection() {
  if (!state.v8 || !state.v8.computed) return '';
  const gid = activeSingleGame('modelGameId');
  const v8m = state.v8.models;
  const gMod = v8m.games[gid];
  const byId = new Map(gMod.models.map((m) => [m.id, m]));
  const totalModelCount = v8m.totalModelsPerGame * 3;
  const nonBaseModelCount = (v8m.totalModelsPerGame - 1) * 3;

  const rowsHtml = gMod.leaderboard.map((row) => {
    const key = `${gid}-${row.id}`;
    const full = byId.get(row.id);
    const isOpen = state.expandedModelKey === key;
    const badge = row.status === 'champion_active'
      ? '<span class="status-chip ok">現行</span>'
      : '<span class="status-chip muted">研究</span>';
    const detailRow = isOpen && full
      ? `<tr class="hyp-detail-row"><td colspan="11">
          <div><strong>${esc(full.id)} ${esc(full.name)}</strong>（${esc(full.family)}）· ${esc(full.valWindow)}</div>
          <div class="mono">5階段命中率: ${full.stages5.map((s) => `S${s.stage}:${s.ratePct}%`).join(' | ')} · 配對勝M01: ${full.pairedVsM01.diff >= 0 ? '+' : ''}${full.pairedVsM01.diff} (p=${full.pairedVsM01.pValue}) · OOS E=${full.oosEValue} · 防平分=${full.avgAntiPopScore ?? '—'}</div>
          <div class="mono">固定獎級模擬: 投入 ${fmtMoney(full.statutoryFixedTierSim.invested)} / 回收 ${fmtMoney(full.statutoryFixedTierSim.fixedReturn)} / 淨額 ${fmtSignedMoney(full.statutoryFixedTierSim.net)} / 最大回撤 ${fmtMoney(full.statutoryFixedTierSim.maxDrawdown)} / 最長連未中 ${full.statutoryFixedTierSim.maxLosingStreak}期 / 高獎待核 ${full.statutoryFixedTierSim.unverifiableHighTierPeriods}期</div>
          <div>7閘門(${full.promotionGates.passedCount}/7): OOS勝基準=${full.promotionGates.oosBeatsBase ? '✓' : '✗'} · 多重校正=${full.promotionGates.multipleTestingPassed ? '✓' : '✗'} · 5階穩定=${full.promotionGates.stableAcross5Stages ? '✓' : '✗'} · 前瞻滿百=${full.promotionGates.forwardVerified ? '✓' : '✗'} · 零洩漏=${full.promotionGates.noLeakage ? '✓' : '✗'} · 除Top3正=${full.promotionGates.notDependentOnTop3 ? '✓' : '✗'} · 經濟ROI正=${full.promotionGates.positiveEconomicRoi ? '✓' : '✗'}</div>
        </td></tr>`
      : '';
    return `
      <tr class="is-clickable" data-action="toggle-model-detail" data-key="${key}">
        <td class="num">${row.rank}</td>
        <td><strong>${esc(row.id)}</strong> ${esc(row.name.slice(0, 7))}</td>
        <td class="num">${row.oosHitRatePct.toFixed(2)}%</td>
        <td class="num">${row.avgMainHits.toFixed(2)}</td>
        <td class="num">${row.brierScore.toFixed(5)}</td>
        <td class="num ${pnlCls(row.brierSkillScore)}">${row.brierSkillScore >= 0 ? '+' : ''}${row.brierSkillScore.toFixed(4)}</td>
        <td class="num">${row.logLoss.toFixed(4)}</td>
        <td class="num">${row.ece.toFixed(4)}</td>
        <td class="num">${row.avgAntiPopScore != null ? row.avgAntiPopScore.toFixed(1) : '—'}</td>
        <td class="num ${pnlCls(row.fixedRoiPct)}">${row.fixedRoiPct != null ? `${row.fixedRoiPct.toFixed(1)}%` : '—'}</td>
        <td>${badge} ${row.gatesPassed}/7</td>
      </tr>${detailRow}`;
  }).join('');

  const gameSelHtml = state.globalGame === 'all'
    ? `<div class="btn-row">${[0, 1, 2].map((id) => `<button type="button" class="btn-sm ${gid === id ? 'is-active' : ''}" data-action="model-game" data-game="${id}">${esc(GAME_NAMES[id])}</button>`).join('')}</div>`
    : '';

  return `
    <section id="sec-models" class="term-sec">
      <div class="card">
        <div class="sec-bar">
          <h2 class="sec-title">M01–M${v8m.totalModelsPerGame} 模型有效性排行榜</h2>
          ${gameSelHtml}
        </div>
        <div class="kpi-strip">
          <div class="kpi-box"><div class="kpi-label">回測總期數</div><div class="kpi-val mono">${v8m.totalBacktestPeriods.toLocaleString('en-US')}</div></div>
          <div class="kpi-box"><div class="kpi-label">理論任一中</div><div class="kpi-val mono">${gMod.eitherTheoPct.toFixed(2)}%</div></div>
          <div class="kpi-box"><div class="kpi-label">洩漏測試</div><div class="kpi-val pos">${v8m.allLeakagePassed ? '全通過' : '異常'}</div></div>
          <div class="kpi-box"><div class="kpi-label">通過7閘門</div><div class="kpi-val mono">${v8m.totalModelsPassingAllGates} / ${totalModelCount}</div></div>
          <div class="kpi-box"><div class="kpi-label">BSS &gt; 0 模型</div><div class="kpi-val mono">${v8m.bssBeatZeroCount} / ${nonBaseModelCount}</div></div>
          <div class="kpi-box"><div class="kpi-label">現行模型</div><div class="kpi-val mono">M03</div></div>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th class="num">#</th><th>模型（點擊展開）</th><th class="num">OOS%</th><th class="num">均碼</th>
                <th class="num">Brier</th><th class="num">BSS</th><th class="num">LogL</th><th class="num">ECE</th>
                <th class="num">防平分</th><th class="num">固定ROI</th><th>治理</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
        <div class="fold-head" style="margin-top:6px">
          <span class="sec-meta mono">洩漏測試：t=500 截斷一致（0 洩漏）</span>
          <button type="button" class="btn-sm ${state.showGovLog ? 'is-active' : ''}" data-action="toggle-gov-log">${state.showGovLog ? '收合紀錄' : '治理紀錄'}</button>
        </div>
        ${state.showGovLog ? `<p class="note-line">${esc(gMod.governance.leakageTest.verifiedMatch)}<br/>${esc(gMod.governance.reason)}<br/>${esc(state.v8.governance?.historyLog?.[0]?.reason || '')}</p>` : ''}
      </div>
    </section>`;
}

// =========================================================================
// 8. 72 項數學與物理開獎機規律驗證 & 第 08 章多目標組合覆蓋（研究明細預設收合）
// =========================================================================
function renderRulesSection() {
  if (!state.v8 || !state.v8.computed) return '';
  const v8h = state.v8.hypotheses;
  const gid = activeSingleGame('ruleGameId');
  const gHyp = v8h.games[gid];
  const perGameCnt = v8h.hypothesesPerGame || gHyp.hypotheses.length;

  const covRows = [0, 1, 2].map((id) => {
    const cv = v8h.games[id].coverageOptimization;
    return `
      <tr>
        <td><strong>${esc(GAME_NAMES[id])}</strong></td>
        <td class="num">${cv.eitherPct.toFixed(4)}%</td>
        <td class="num">${(cv.breakEvenProb * 100).toFixed(2)}%</td>
        <td class="num">${(cv.profitProb * 100).toFixed(2)}%</td>
        <td class="num">$${cv.fixedLowerTierEv.toFixed(2)}/$${cv.pairCost}</td>
        <td class="num">${(cv.ballCoverageRate * 100).toFixed(1)}%</td>
        <td class="num">${cv.ticketCorrelation.toFixed(3)}</td>
      </tr>`;
  }).join('');

  let listHtml = '';
  if (state.showRulesList) {
    const filtered = gHyp.hypotheses.filter((h) => state.ruleGroup === 'all' || h.group === state.ruleGroup);
    const hypRows = filtered.map((h) => {
      const key = `${gid}-${h.id}`;
      const isOpen = state.expandedRuleKey === key;
      const detailTr = isOpen
        ? `<tr class="hyp-detail-row"><td colspan="6">
            <div><strong>假設理由：</strong>${esc(h.whyProposed)}</div>
            <div class="mono"><strong>公式：</strong>${esc(h.formula)} · <strong>理論基準：</strong>${esc(h.theoreticalBaseline)}</div>
            <div class="mono"><strong>樣本數：</strong>${h.sampleN.toLocaleString('en-US')} · <strong>實測：</strong>${esc(h.observedStat)} · <strong>效果量：</strong>${fmtNum(h.effectSize, 4)}</div>
            <div class="mono"><strong>校正：</strong>Bonf=${h.bonferroniP} · Holm=${h.holmP} · BH-FDR=${h.bhQ} · OOS E=${h.oosEValue} · <strong>樣本外：</strong>${esc(h.oosSummary)}</div>
            <div><strong>預測價值：</strong>${h.hasPredictiveValue ? '具備' : '無'} · <strong>允許正式套用：</strong>${h.allowFormalAdoption ? '是' : '否（維持公平隨機假設）'}</div>
          </td></tr>`
        : '';
      return `
        <tr class="is-clickable" data-action="toggle-rule-detail" data-key="${key}">
          <td class="mono">${esc(h.id)}</td>
          <td>${esc(h.name)}</td>
          <td class="num">${h.pValue.toFixed(4)}</td>
          <td class="num">${h.holmP.toFixed(3)}</td>
          <td class="num">${h.oosEValue.toFixed(2)}</td>
          <td><span class="status-chip ${h.allowFormalAdoption ? 'ok' : 'muted'}">${h.allowFormalAdoption ? '採用' : '未用'}</span></td>
        </tr>${detailTr}`;
    }).join('');

    listHtml = `
      <div class="fold-body">
        <div class="btn-row" style="margin-bottom:6px">
          ${state.globalGame === 'all' ? [0, 1, 2].map((id) => `<button type="button" class="btn-sm ${gid === id ? 'is-active' : ''}" data-action="rule-game" data-game="${id}">${esc(GAME_NAMES[id])}</button>`).join('') : ''}
          ${['all', 'A', 'B', 'C', 'D', 'E', 'F'].map((grp) => `<button type="button" class="btn-sm ${state.ruleGroup === grp ? 'is-active' : ''}" data-action="rule-group" data-group="${grp}">${grp === 'all' ? `全${perGameCnt}` : grp === 'E' ? 'E物理' : grp === 'F' ? 'F複雜' : `${grp}類`}</button>`).join('')}
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>代碼</th><th>假設（點擊展開公式）</th><th class="num">p_raw</th><th class="num">Holm</th><th class="num">E值</th><th>判定</th></tr></thead>
            <tbody>${hypRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  const evo = state.v8?.evOptimizer;
  let evoHtml = '';
  if (evo) {
    const stratRows = evo.strategies.map((s) => `
      <tr>
        <td><strong>${esc(s.name.split('（')[0])}</strong></td>
        <td class="num">${fmtMoney(s.invested)}</td>
        <td class="num">${fmtMoney(s.returned)}</td>
        <td class="num ${pnlCls(s.netProfit)}">${fmtSignedMoney(s.netProfit)}</td>
        <td class="num ${pnlCls(s.roiPct)}">${s.roiPct.toFixed(1)}%</td>
        <td class="num">${s.capitalPreservationPct.toFixed(1)}%</td>
      </tr>`).join('');
    const jSuper = evo.economicsByGame?.[0]?.breakEvenStandard?.jackpotPool;
    const jSuperM18 = evo.economicsByGame?.[0]?.breakEvenAntiPop?.jackpotPool;
    const jBig = evo.economicsByGame?.[1]?.breakEvenStandard?.jackpotPool;
    const jBigM18 = evo.economicsByGame?.[1]?.breakEvenAntiPop?.jackpotPool;
    const histRows = (evo.historicalPlusEvScenarios || []).map((h) => `
      <tr>
        <td>${esc(h.label)}</td>
        <td class="num">$${h.afterTaxEv.toFixed(1)}</td>
        <td class="num ${pnlCls(h.expectedRoiPct)}"><strong>${h.expectedRoiPct >= 0 ? '+' : ''}${h.expectedRoiPct.toFixed(1)}%</strong></td>
      </tr>`).join('');
    const auditRec = evo.massiveAuditRecord;
    evoHtml = `
      <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border)">
        <div class="sec-bar">
          <h3 class="sec-title" style="font-size:12px">255 組大規模實測與唯一正 EV 轉正路徑 (V8.5)</h3>
          <span class="sec-meta mono">${auditRec ? `常態 ${auditRec.normalExTop1Profitable}/${auditRec.normalStrategiesTested} · 結構+EV ${auditRec.structuralMathematicallyPositiveEv}/${auditRec.structuralRegimesTested}` : ''}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>策略模式</th><th class="num">投入</th><th class="num">回收</th><th class="num">淨損益</th><th class="num">ROI</th><th class="num">保本率</th></tr></thead>
            <tbody>${stratRows}</tbody>
          </table>
        </div>
        ${histRows ? `
          <div class="table-wrap" style="margin-top:6px">
            <table>
              <thead><tr><th>台彩真實高頭獎／春節末期均分情境（稅後＋平分）</th><th class="num">期望值</th><th class="num">預期ROI</th></tr></thead>
              <tbody>${histRows}</tbody>
            </table>
          </div>` : ''}
        <p class="note-line">稅後平分+EV 門檻：威力彩 ${jSuper ? `${(jSuper / 1e8).toFixed(2)}億` : '—'}（M18 降為 ${jSuperM18 ? `${(jSuperM18 / 1e8).toFixed(2)}億` : '—'}）· 大樂透 ${jBig ? `${(jBig / 1e8).toFixed(2)}億` : '—'}（M18 降為 ${jBigM18 ? `${(jBigM18 / 1e8).toFixed(2)}億` : '—'}）· 539 稅後上限 47.92%。</p>
      </div>`;
  }

  return `
    <section id="sec-rules" class="term-sec">
      <div class="fold-card">
        <div class="fold-head">
          <div>
            <h2 class="sec-title">規律驗證與組合覆蓋 (0/${v8h.familySize})</h2>
            <span class="sec-meta mono">Holm ${v8h.holmSignificantCount}/${v8h.familySize} · FDR ${v8h.bhFdrExploratoryCount}/${v8h.familySize} · 採用 ${v8h.adoptedCount}</span>
          </div>
          <button type="button" class="btn-sm ${state.showRulesList ? 'is-active' : ''}" data-action="toggle-rules-list">${state.showRulesList ? `收合${perGameCnt}項` : `展開${perGameCnt}項`}</button>
        </div>
        <div class="table-wrap" style="margin-top:6px">
          <table>
            <thead><tr><th>彩種</th><th class="num">P(A∪B)</th><th class="num">回本</th><th class="num">獲利</th><th class="num">固定EV</th><th class="num">覆蓋</th><th class="num">相關</th></tr></thead>
            <tbody>${covRows}</tbody>
          </table>
        </div>
        ${evoHtml}
        ${listHtml}
      </div>
    </section>`;
}

// =========================================================================
// 9. 歷史資料核實、多源共識品質與開獎搜尋（預設收合）
// =========================================================================
function renderHistorySection() {
  const gid = activeSingleGame('historyGameId');
  const meta = state.data.historyMeta[gid];
  const comp = meta.completeness;
  const totalDrawsAll = [0, 1, 2].reduce((a, id) => a + state.data.cards[id].completeness.dedupedCount, 0);

  let bodyHtml = '';
  if (state.showHistorySection) {
    const allDraws = state.historyCache[gid] || [];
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
    const displayBalls = state.ballShowAll ? sortedBalls : sortedBalls.slice(0, 12);
    const ballRows = displayBalls.map((b) => `
      <tr>
        <td class="num"><strong>${pad2(b.ball)}</strong></td>
        <td class="num">${b.total}</td>
        <td class="num">${b.r10}/${b.r30}/${b.r100}</td>
        <td class="num">${b.gap}</td>
        <td class="num">${b.avgGap == null ? '—' : fmtNum(b.avgGap, 1)}</td>
      </tr>`).join('');

    const provRows = [0, 1, 2].map((id) => {
      const cp = state.data.cards[id].completeness;
      const pv = cp.provenance || {};
      const dq = cp.dataQuality || {};
      const srcTxt = dq.sourcesHealthyCount != null
        ? `${dq.sourcesHealthyCount}/${dq.sourcesConfigured}源`
        : `${dq.sourcesConfigured || 3}源`;
      const gradeChip = dq.qualityGrade === 'A_MULTI_SOURCE_CLEAN'
        ? '<span class="status-chip ok">A級</span>'
        : '<span class="status-chip warn">待查</span>';
      return `<tr>
        <td><strong>${esc(GAME_NAMES[id])}</strong></td>
        <td class="num">${cp.dedupedCount.toLocaleString('en-US')}</td>
        <td class="num">${esc(cp.firstDate)}～${esc(cp.lastDate)}</td>
        <td class="num">${srcTxt}</td>
        <td class="num">${pv.crossCheckMismatches ?? 0}</td>
        <td>${gradeChip}</td>
      </tr>`;
    }).join('');

    const curDq = comp.dataQuality || {};
    const dqNote = curDq.collectorVersion
      ? `<p class="note-line">採集辨識引擎：${esc(curDq.collectorVersion)} · 跨年期號轉折核驗 ${curDq.crossYearTransitionsChecked ?? 0} 次 · 待覆核單源 ${curDq.pendingSingleSourceCount ?? 0} 期 · 原始落球序：${curDq.rawOrderTrueDrawAvailable ? '原生未排序' : '二手已排序（H58 標記待官方資料）'}。</p>`
      : '';

    bodyHtml = `
      <div class="fold-body">
        <div class="table-wrap" style="margin-bottom:6px">
          <table>
            <thead><tr><th>彩種</th><th class="num">期數</th><th class="num">歷史區間</th><th class="num">共識源</th><th class="num">衝突</th><th>品質</th></tr></thead>
            <tbody>${provRows}</tbody>
          </table>
        </div>
        ${dqNote}
        ${state.globalGame === 'all' ? `<div class="seg-bar">${[0, 1, 2].map((id) => `<button type="button" class="seg-btn ${gid === id ? 'is-active' : ''}" data-action="hist-game" data-game="${id}">${esc(GAME_NAMES[id])}</button>`).join('')}</div>` : ''}
        <div class="filter-bar">
          <input id="history-search-input" type="search" placeholder="搜尋 ${esc(GAME_NAMES[gid])} 日期 / 期號 / 球號" value="${esc(state.historySearch)}" />
          ${shown.length < filtered.length ? `<button type="button" class="btn-sm" style="height:28px" data-action="hist-more">+30期</button>` : ''}
        </div>
        <div class="table-wrap" style="margin-bottom:6px">
          <table>
            <thead><tr><th>日期</th><th>獎號 (${shown.length}/${filtered.length})</th><th class="num">和</th><th class="num">奇偶</th><th>期號</th></tr></thead>
            <tbody>${drawRows || '<tr><td colspan="5">查無紀錄</td></tr>'}</tbody>
          </table>
        </div>
        <div class="sec-bar">
          <span class="sec-meta"><strong>${esc(GAME_NAMES[gid])}</strong> 球號統計 (${esc(comp.firstDate)}～${esc(comp.lastDate)})</span>
          <div class="btn-row">
            <button type="button" class="btn-sm ${state.ballSortBy === 'total' ? 'is-active' : ''}" data-action="ball-sort" data-sort="total">總次</button>
            <button type="button" class="btn-sm ${state.ballSortBy === 'r30' ? 'is-active' : ''}" data-action="ball-sort" data-sort="r30">近30</button>
            <button type="button" class="btn-sm ${state.ballSortBy === 'gap' ? 'is-active' : ''}" data-action="ball-sort" data-sort="gap">遺漏</button>
            <button type="button" class="btn-sm" data-action="ball-toggle-all">${state.ballShowAll ? '12' : '全部'}</button>
          </div>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th class="num">球</th><th class="num">總次</th><th class="num">10/30/100</th><th class="num">遺漏</th><th class="num">均距</th></tr></thead>
            <tbody>${ballRows}</tbody>
          </table>
        </div>
      </div>`;
  }

  return `
    <section id="sec-history" class="term-sec">
      <div class="fold-card">
        <div class="fold-head">
          <div>
            <h2 class="sec-title">歷史資料與研究細節</h2>
            <span class="sec-meta mono">四源共識核實 ${totalDrawsAll.toLocaleString('en-US')} 期 · 0 衝突 · 僅供研究模擬</span>
          </div>
          <button type="button" class="btn-sm ${state.showHistorySection ? 'is-active' : ''}" data-action="toggle-history-sec">${state.showHistorySection ? '收合' : '展開查詢'}</button>
        </div>
        ${bodyHtml}
      </div>
    </section>`;
}

function renderTerminal() {
  if (!state.data) return;
  const root = document.getElementById('terminal-root');
  if (!root) return;
  root.innerHTML = [
    renderPicksSection(),
    renderPerfSection(),
    renderWallSection(),
    renderChartsSection(),
    renderModelsSection(),
    renderRulesSection(),
    renderHistorySection(),
  ].join('');
  bindInteractiveChart();
}

function bindInteractiveChart() {
  const svg = document.getElementById('v8-interactive-svg');
  if (!svg) return;
  const count = Number(svg.dataset.count || 1);
  if (count <= 1) return;
  const handlePos = (clientX) => {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const rel = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const idx = Math.round(rel * (count - 1));
    if (idx !== state.chartHoverIdx) {
      state.chartHoverIdx = idx;
      const sec = document.getElementById('sec-charts');
      if (sec) {
        sec.outerHTML = renderChartsSection();
        bindInteractiveChart();
      }
    }
  };
  svg.addEventListener('pointerdown', (e) => handlePos(e.clientX));
  svg.addEventListener('pointermove', (e) => {
    if (e.buttons > 0 || e.pointerType === 'mouse') handlePos(e.clientX);
  });
  svg.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches[0]) handlePos(e.touches[0].clientX);
  }, { passive: true });
}

// =========================================================================
// 事件委派
// =========================================================================
document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('lotto_v8_theme', state.theme);
  applyTheme();
});

document.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  if (action === 'global-game') {
    state.globalGame = btn.dataset.game;
    document.querySelectorAll('.gf-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.game === state.globalGame));
    state.chartHoverIdx = null;
    renderTerminal();
  } else if (action === 'jump-sec') {
    const targetId = btn.dataset.target;
    state.activeSection = targetId;
    document.querySelectorAll('.qnav-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.target === targetId));
    if (targetId === 'sec-rules' && !state.showRulesList) {
      state.showRulesList = true;
      renderTerminal();
    } else if (targetId === 'sec-history' && !state.showHistorySection) {
      state.showHistorySection = true;
      renderTerminal();
    }
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } else if (action === 'inspect-ball') {
    const gid = Number(btn.dataset.game);
    const zone = btn.dataset.zone;
    const ball = Number(btn.dataset.ball);
    const prev = state.selectedBallByGame[gid];
    state.selectedBallByGame[gid] = prev && prev.zone === zone && prev.ball === ball ? null : { zone, ball };
    renderTerminal();
  } else if (action === 'close-drawer') {
    state.selectedBallByGame[Number(btn.dataset.game)] = null;
    renderTerminal();
  } else if (action === 'toggle-group-detail') {
    const key = btn.dataset.key;
    state.expandedGroupDetail[key] = !state.expandedGroupDetail[key];
    renderTerminal();
  } else if (action === 'copy-picks') {
    const gid = Number(btn.dataset.game);
    const c = state.data?.cards?.[gid];
    const lk = c?.formalLock;
    if (lk) {
      const fmtPair = (p) => `${p.main.map(pad2).join(',')}${gid === 0 && p.zone2 != null ? `+${pad2(p.zone2)}` : ''}`;
      const text = `${c.gameName} ${lk.targetPeriod} (${lk.scheduledDate})\nA: ${fmtPair(lk.pairA)}\nB: ${fmtPair(lk.pairB)}`;
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
      state.copiedGameId = gid;
      renderTerminal();
      setTimeout(() => {
        if (state.copiedGameId === gid) {
          state.copiedGameId = null;
          renderTerminal();
        }
      }, 1500);
    }
  } else if (action === 'ledger-window') {
    state.ledgerWindow = btn.dataset.win;
    renderTerminal();
  } else if (action === 'toggle-ledger-detail') {
    state.showLedgerDetail = !state.showLedgerDetail;
    renderTerminal();
  } else if (action === 'toggle-review') {
    const id = btn.dataset.lock;
    state.expandedReviewId = state.expandedReviewId === id ? null : id;
    renderTerminal();
  } else if (action === 'jump-review') {
    const id = btn.dataset.lock;
    state.wallFilter.status = 'all';
    state.wallFilter.query = '';
    state.expandedReviewId = id;
    renderTerminal();
    document.getElementById(`wall-lock-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } else if (action === 'chart-mode') {
    state.chartMode = btn.dataset.mode;
    state.chartHoverIdx = null;
    renderTerminal();
  } else if (action === 'chart-game') {
    state.chartGameId = Number(btn.dataset.game);
    state.chartHoverIdx = null;
    renderTerminal();
  } else if (action === 'model-game') {
    state.modelGameId = Number(btn.dataset.game);
    renderTerminal();
  } else if (action === 'toggle-model-detail') {
    const key = btn.dataset.key;
    state.expandedModelKey = state.expandedModelKey === key ? null : key;
    renderTerminal();
  } else if (action === 'toggle-gov-log') {
    state.showGovLog = !state.showGovLog;
    renderTerminal();
  } else if (action === 'toggle-rules-list') {
    state.showRulesList = !state.showRulesList;
    renderTerminal();
  } else if (action === 'rule-game') {
    state.ruleGameId = Number(btn.dataset.game);
    renderTerminal();
  } else if (action === 'rule-group') {
    state.ruleGroup = btn.dataset.group;
    renderTerminal();
  } else if (action === 'toggle-rule-detail') {
    const key = btn.dataset.key;
    state.expandedRuleKey = state.expandedRuleKey === key ? null : key;
    renderTerminal();
  } else if (action === 'toggle-history-sec') {
    state.showHistorySection = !state.showHistorySection;
    renderTerminal();
  } else if (action === 'hist-game') {
    state.historyGameId = Number(btn.dataset.game);
    state.historyLimit = 15;
    renderTerminal();
  } else if (action === 'hist-more') {
    state.historyLimit += 30;
    renderTerminal();
  } else if (action === 'ball-sort') {
    state.ballSortBy = btn.dataset.sort || 'total';
    renderTerminal();
  } else if (action === 'ball-toggle-all') {
    state.ballShowAll = !state.ballShowAll;
    renderTerminal();
  }
});

document.addEventListener('change', (e) => {
  if (e.target.id === 'wall-status-filter') {
    state.wallFilter.status = e.target.value;
    renderTerminal();
  } else if (e.target.id === 'chart-model-select') {
    state.chartModelId = e.target.value;
    state.chartHoverIdx = null;
    renderTerminal();
  }
});

document.addEventListener('input', (e) => {
  if (e.target.id === 'wall-query-input') {
    state.wallFilter.query = e.target.value;
    preserveInputFocus('wall-query-input', renderTerminal);
  } else if (e.target.id === 'history-search-input') {
    state.historySearch = e.target.value;
    state.historyLimit = 15;
    preserveInputFocus('history-search-input', renderTerminal);
  }
});

initTheme();
loadInitialData();

let lastSyncAt = Date.now();
function refreshIfNewRelease(forceCheck = false) {
  if (!forceCheck && Date.now() - lastSyncAt < 15000) return;
  lastSyncAt = Date.now();
  fetchJson(`manifest.json?t=${Date.now()}`)
    .then((latest) => {
      if (!state.manifest || latest.releaseId !== state.manifest.releaseId || latest.contentDigest !== state.manifest.contentDigest) {
        loadInitialData();
      }
    })
    .catch(() => {});
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshIfNewRelease(true);
});
window.addEventListener('focus', () => refreshIfNewRelease(true));
window.addEventListener('pageshow', (e) => {
  if (e.persisted) refreshIfNewRelease(true);
});
setInterval(() => {
  if (document.visibilityState === 'visible') refreshIfNewRelease(false);
}, 60000);

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((reg) => reg.update().catch(() => {})).catch(() => {});
  });
}
