/**
 * statistics-controller.ts — Statistics panel UI controller.
 */

import { getStats, formatTime, winRate, avgTime, reset } from '../services/statistics';
import { getHistory, clearHistory } from '../services/history';
import { setText } from '../ui/dom-helpers';
import { showModal } from '../ui/ui';
import { FocusTrap } from '../ui/accessibility';

let trap: FocusTrap | null = null;

const HISTORY_DISPLAY_LIMIT = 100;
let activeTab: 'summary' | 'history' = 'summary';

// ─── Panel open / close ─────────────────────────────────────────────────────

export function open(): void {
  refresh();
  const panel = document.getElementById("stats-panel");
  const scrim = document.getElementById("stats-scrim");
  if (panel) { panel.classList.add("open"); panel.setAttribute("aria-hidden", "false"); }
  if (scrim) { scrim.classList.add("visible"); scrim.setAttribute("aria-hidden", "false"); }
  if (panel) {
    trap?.deactivate();
    trap = new FocusTrap({ container: panel, onEscape: close, isolateBackground: true, restoreFocus: true });
    trap.activate();
  }
}

export function close(): void {
  const panel = document.getElementById("stats-panel");
  const scrim = document.getElementById("stats-scrim");
  if (panel) { panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); }
  if (scrim) { scrim.classList.remove("visible"); scrim.setAttribute("aria-hidden", "true"); }
  trap?.deactivate();
  trap = null;
}

// ─── Tab switching ───────────────────────────────────────────────────────────

export function switchTab(tab: 'summary' | 'history'): void {
  activeTab = tab;
  const summaryPane = document.getElementById('stats-summary-pane');
  const historyPane = document.getElementById('stats-history-pane');
  const summaryBtn  = document.getElementById('stats-tab-summary');
  const historyBtn  = document.getElementById('stats-tab-history');

  if (tab === 'summary') {
    summaryPane?.removeAttribute('hidden');
    historyPane?.setAttribute('hidden', '');
    summaryBtn?.setAttribute('aria-selected', 'true');
    historyBtn?.setAttribute('aria-selected', 'false');
  } else {
    historyPane?.removeAttribute('hidden');
    summaryPane?.setAttribute('hidden', '');
    historyBtn?.setAttribute('aria-selected', 'true');
    summaryBtn?.setAttribute('aria-selected', 'false');
    refreshHistory();
  }
}

// ─── Populate summary ────────────────────────────────────────────────────────

export function refresh(): void {
  const s = getStats();
  let totalWon = 0, totalLost = 0;
  const difficulties = ["easy", "medium", "hard", "expert", "imported"];
  for (const d of difficulties) {
    const pd = s.perDifficulty[d];
    totalWon += pd.won;
    totalLost += pd.lost;
    setText("stats-" + d + "-won", pd.won);
    setText("stats-" + d + "-lost", pd.lost);
    setText("stats-" + d + "-best", formatTime(pd.bestTime));
    setText("stats-" + d + "-avg", avgTime(pd.totalWinTime, pd.won));
  }
  const totalGames = totalWon + totalLost;
  setText("stats-total-games", totalGames);
  setText("stats-win-pct", winRate(totalWon, totalLost));
  setText("stats-current-streak", s.currentStreak);
  setText("stats-longest-streak", s.longestStreak);
  setText("stats-total-time", formatTime(s.totalPlayTime));
  setText("stats-hints-used", s.totalHintsUsed);

  if (activeTab === 'history') refreshHistory();
}

// ─── Populate history ────────────────────────────────────────────────────────

export function refreshHistory(): void {
  const entries = getHistory().slice().reverse().slice(0, HISTORY_DISPLAY_LIMIT);
  const tbody  = document.getElementById('stats-history-list') as HTMLElement | null;
  const empty  = document.getElementById('stats-history-empty');
  if (!tbody) return;

  tbody.innerHTML = '';

  if (entries.length === 0) {
    empty?.removeAttribute('hidden');
    return;
  }
  empty?.setAttribute('hidden', '');

  for (const e of entries) {
    const tr = document.createElement('tr');
    tr.setAttribute('tabindex', '0');
    const diff = (e.difficulty === 'imported' || e.difficulty === 'manual') ? '—' : e.difficulty;
    const time = formatHistoryTime(e.timeSeconds);
    const result = e.outcome === 'win' ? 'Solved' : 'Failed';
    // Build cells safely — no raw HTML injection
    const cells = [e.date, e.type, diff, time, String(e.mistakes), String(e.hintsUsed), result];
    for (const text of cells) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  attachRowKeyNav(tbody);
}

function formatHistoryTime(seconds: number): string {
  if (seconds >= 3600) {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function attachRowKeyNav(tbody: HTMLElement): void {
  tbody.addEventListener('keydown', (e: KeyboardEvent) => {
    const rows = Array.from(tbody.querySelectorAll<HTMLElement>('tr[tabindex="0"]'));
    const idx  = rows.indexOf(document.activeElement as HTMLElement);
    if (idx === -1) return;
    if (e.key === 'ArrowDown' && idx < rows.length - 1) {
      e.preventDefault();
      rows[idx + 1].focus();
    } else if (e.key === 'ArrowUp' && idx > 0) {
      e.preventDefault();
      rows[idx - 1].focus();
    }
  });
}

// ─── Event wiring ───────────────────────────────────────────────────────────

export function init(): void {
  const statsBtn = document.getElementById("btn-stats");
  if (statsBtn) statsBtn.addEventListener("click", open);

  const closeBtn = document.getElementById("btn-stats-close");
  if (closeBtn) closeBtn.addEventListener("click", close);

  const scrim = document.getElementById("stats-scrim");
  if (scrim) scrim.addEventListener("click", close);

  const summaryTabBtn = document.getElementById('stats-tab-summary');
  if (summaryTabBtn) summaryTabBtn.addEventListener('click', () => switchTab('summary'));
  const historyTabBtn = document.getElementById('stats-tab-history');
  if (historyTabBtn) historyTabBtn.addEventListener('click', () => switchTab('history'));

  const resetBtn = document.getElementById("btn-stats-reset");
  if (resetBtn) {
    resetBtn.addEventListener("click", () => {
      showModal({
        title: "Reset Statistics?",
        body: "This will permanently delete all your game statistics. This cannot be undone.",
        buttons: [
          { label: "Reset", primary: true, onClick: () => { reset(); refresh(); } },
          { label: "Cancel", primary: false }
        ]
      });
    });
  }

  const clearHistoryBtn = document.getElementById('btn-history-clear');
  if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener('click', () => {
      showModal({
        title: 'Clear all game history?',
        body: 'This action cannot be undone.',
        buttons: [
          {
            label: 'Clear History',
            primary: true,
            onClick: () => {
              const ok = clearHistory();
              if (ok) {
                refreshHistory();
              } else {
                showModal({
                  title: 'Could not clear history',
                  body: 'Storage may be unavailable. Your history has not been changed.',
                  buttons: [{ label: 'OK', primary: true }],
                });
              }
            },
          },
          { label: 'Cancel', primary: false },
        ],
      });
    });
  }
}
