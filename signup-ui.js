import { fetchApplicants, summarizeApplicants } from './signup-data.js';
import snapshot from './signup-snapshot.js';

const byId = (id) => document.getElementById(id);
function element(tag, value, className) {
  const node = document.createElement(tag);
  node.textContent = value;
  if (className) node.className = className;
  return node;
}

function showMilestones(total) {
  let next = '';
  document.querySelectorAll('.milestone').forEach((row) => {
    const progress = row.querySelector('progress');
    const info = row.querySelector('.milestone-info');
    const remaining = Math.max(0, progress.max - total);
    progress.value = Math.min(total, progress.max);
    info.querySelectorAll('.milestone-next, .milestone-remaining').forEach((node) => node.remove());
    const isNext = !next && remaining > 0;
    row.classList.toggle('is-next', isNext);
    if (isNext) {
      const date = info.querySelector('time').textContent;
      next = `次のマイルストーンまであと${remaining}名 · ${date} 累計${progress.max}名`;
      info.append(element('span', '次の目標', 'milestone-next'));
    }
    info.append(element('span', remaining ? `あと${remaining}名` : '達成', 'milestone-remaining'));
  });
  byId('milestone-summary').textContent = next || '最終目標を達成しました！';
}

function showApplicants(applicants) {
  const stats = summarizeApplicants(applicants);
  document.querySelectorAll('[data-signup-count]').forEach((slot) => {
    slot.textContent = `${stats[slot.dataset.signupCount]}名`;
  });
  const homeProgress = byId('home-progress');
  homeProgress.value = Math.min(stats.total, homeProgress.max);
  showMilestones(stats.total);

  const unclassified = byId('signup-unclassified');
  unclassified.hidden = stats.unclassified === 0;
  unclassified.textContent = `参加形式未分類：${stats.unclassified}名`;
  let rank = 0;
  byId('referral-ranking').replaceChildren(...stats.ranking.map(([name, count], i) => {
    if (stats.ranking[i - 1]?.[1] !== count) rank = i + 1;
    return element('li', `${rank}位：${name}（${count}名）`);
  }));
  byId('referral-note').textContent = stats.total
    ? `紹介者なし・未記入：${stats.uncredited}名`
    : '紹介者情報はまだありません。';

  const rows = document.createDocumentFragment();
  for (const { name, ticket, referrer } of stats.roster) {
    const row = element('tr', '');
    row.append(element('td', name || '（名前未記入）'), element('td', ticket || '（種別未記入）'), element('td', referrer || '—'));
    rows.append(row);
  }
  if (!stats.roster.length) {
    const row = element('tr', '');
    const cell = element('td', '現在、申込はありません。');
    cell.colSpan = 3;
    row.append(cell);
    rows.append(row);
  }
  byId('signup-roster').replaceChildren(rows);
}

showApplicants(snapshot);
const source = byId('signup-source');
source.textContent = '最新の集計を取得中…（2026年12月31日 15:15時点の集計を表示）';
fetchApplicants().then((applicants) => {
  showApplicants(applicants);
  source.textContent = 'Googleスプレッドシートから最新の集計を取得しました。';
}, () => {
  source.textContent = '最新の集計を取得できなかったため、2026年12月31日 15:15時点の集計を表示しています。';
});
