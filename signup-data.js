const sheetUrl = 'https://docs.google.com/spreadsheets/d/1myJ-zdTqN7Tg-eczqAA4Gecmthy64V-EID0LUNQj_Jw/gviz/tq';
const sources = [
  { tab: 'シート1', columns: 'B,E,H,M', ticket: 'チケット名', referrer: '紹介者名' },
  { tab: 'Luma申込者', columns: 'B,D,C', ticket: 'チケット種別' },
];

const text = (value) => String(value ?? '').trim();

export function normalizeReferrer(value) {
  const name = text(value);
  const key = name.normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const canonical = '山元来輝';
  return ['山本来輝', canonical, 'raikiyamamoto'].includes(key) ? canonical : name;
}

export function parseSheet(response, source) {
  const wrapper = response.match(/^\s*(?:\/\*O_o\*\/\s*)?google\.visualization\.Query\.setResponse\(([\s\S]*)\);?\s*$/);
  const data = JSON.parse(wrapper ? wrapper[1] : response);
  const table = data.table;
  if (data.status !== 'ok' || !Array.isArray(table?.cols) || !Array.isArray(table.rows)) {
    throw new Error('Invalid Google Sheets response');
  }
  const find = (label) => {
    const index = table.cols.findIndex((column) => text(column.label) === label);
    if (index < 0) throw new Error('Unexpected Google Sheets column layout');
    return index;
  };
  const name = find('名前');
  const ticket = find(source.ticket);
  const email = find('メールアドレス');
  const referrer = source.referrer ? find(source.referrer) : -1;
  return table.rows.flatMap((row) => {
    if (!Array.isArray(row.c)) throw new Error('Invalid Google Sheets row');
    const cell = (index) => text(row.c[index]?.v);
    const item = { name: cell(name), ticket: cell(ticket), email: cell(email).toLowerCase(), referrer: cell(referrer) };
    return item.name || item.email ? [item] : [];
  });
}

export function mergeApplicants(previous, luma) {
  const byEmail = new Map();
  const applicants = [];
  for (const { name, ticket, email, referrer } of [...previous, ...luma]) {
    const key = text(email).toLowerCase();
    const applicant = { name, ticket, referrer };
    // Keep distinct rows with no email. A Luma record replaces all fields from the earlier source.
    if (key && byEmail.has(key)) {
      applicants[byEmail.get(key)] = applicant;
    } else {
      if (key) byEmail.set(key, applicants.length);
      applicants.push(applicant);
    }
  }
  return applicants;
}

export function summarizeApplicants(applicants) {
  let online = 0;
  let onsite = 0;
  let unclassified = 0;
  let uncredited = 0;
  const referrals = new Map();
  const roster = applicants.map(({ name, ticket, referrer }) => {
    const type = text(ticket).normalize('NFKC');
    if (/オンライン|配信|\bonline\b/i.test(type)) online++;
    else if (/現地|会場|対面|\bin[\s-]?person\b|\bon[\s-]?site\b/i.test(type)) onsite++;
    else unclassified++;

    const normalized = normalizeReferrer(referrer);
    if (normalized) referrals.set(normalized, (referrals.get(normalized) || 0) + 1);
    else uncredited++;
    return { name, ticket, referrer: normalized };
  });
  const ranking = [...referrals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ja'));
  return { total: roster.length, online, onsite, unclassified, uncredited, ranking, roster };
}

export async function fetchApplicants() {
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 8000);
  try {
    const [previous, luma] = await Promise.all(sources.map(async (source) => {
      const params = new URLSearchParams({
        tqx: 'out:json', sheet: source.tab, headers: '1', tq: `select ${source.columns}`,
      });
      const result = await fetch(`${sheetUrl}?${params}`, {
        signal: abort.signal, credentials: 'omit', cache: 'no-store',
      });
      if (!result.ok) throw new Error('Unable to fetch Google Sheets');
      return parseSheet(await result.text(), source);
    }));
    return mergeApplicants(previous, luma);
  } finally {
    clearTimeout(timeout);
    abort.abort();
  }
}
