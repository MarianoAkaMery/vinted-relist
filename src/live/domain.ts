/** Public UI data only. No account credentials, internal endpoints or page state. */
export const origin = 'https://www.vinted.it';
export const photoHosts = ['images1.vinted.net', 'images2.vinted.net'];
export const lifetime = 120000;
export type Mode = 'full' | 'repost';
export interface Draft {
  id: string;
  owner: string;
  title: string;
  description: string;
  price: string;
  photos: string[];
  details: Record<string, string>;
}
export interface Job {
  owner: string;
  item: string;
  tab: number;
  nonce: string;
  expires: number;
  mode: Mode;
  phase: 'inspect' | 'draft' | 'fill';
  draft?: Draft;
}
export function localPath(input: string) {
  try {
    const url = new URL(input, origin);
    return url.origin === origin && !url.username && !url.password ? url.pathname : '';
  } catch { return ''; }
}
export function memberId(url: string) {
  return /^\/member\/(\d+)(?:-[^/]*)?\/?$/.exec(localPath(url))?.[1] || '';
}
export function itemId(url: string) {
  return /^\/items\/(\d+)(?:-[^/]*)?\/?$/.exec(localPath(url))?.[1] || '';
}
export function isNew(url: string) { return /^\/items\/new\/?$/.test(localPath(url)); }
export function photoAllowed(src: string) {
  try {
    const url = new URL(src);
    return url.protocol === 'https:' && photoHosts.includes(url.hostname) &&
      !url.username && !url.password && !url.port;
  } catch { return false; }
}
/** Read the item price, never the nearby buyer protection total. */
export function euro(raw: string) {
  const s = raw.replace(/[\s\u00a0\u202f]/g, '');
  if (!/^(?:€[\d.,]+|[\d.,]+€)$/.test(s)) return '';
  const digits = s.replace('€', '');
  const match = /^(\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)(?:([,.])(\d{1,2}))?$/.exec(digits);
  if (!match || (match[2] && match[1].includes(match[2]))) return '';
  const result = match[1].replace(/[,.]/g, '')+'.'+(match[3] || '').padEnd(2, '0');
  return Number(result)>0 && Number(result)<=30000 ? result : '';
}
export function uniquePhotos(items: {index:number;src:string}[]) {
  const seen = new Map<number,string>();
  for (const {index, src} of items) {
    if (!photoAllowed(src) || (seen.has(index) && seen.get(index)!==src)) return [];
    seen.set(index, src);
  }
  const rows = [...seen.entries()].sort((a,b) => a[0]-b[0]);
  if (rows.length>20 || rows.some(([i], pos)=>i!==pos+1)) return [];
  return rows.map(([,src])=>src);
}
export function nativeLabel(text: string) {
  return /^(ripubblica(?: (?:l['’])?annuncio)?|rimetti in vendita|relist(?: item)?|re-list(?: item)?|list again|repost)$/i.test(text.trim());
}
export function unavailable(text: string) {
  return /^(?:vendut[oa]|riservat[oa]|prenotat[oa]|nascost[oa]|eliminat[oa]|bozza|in revisione|sold|reserved|hidden|deleted|draft|under review|removed)$/im.test(text.trim());
}

/** Treat display-only differences between DOM text and native form values as
 * equivalent. Keep punctuation, words, case and accents significant. */
export function sameText(actual:string, expected:string) {
  const clean=(s:string)=>s.normalize('NFC').replace(/[\u200B\uFEFF]/g,'').trim().replace(/\s+/gu,' ');
  const actualText=clean(actual);
  return !!actualText && actualText===clean(expected);
}

/** Accept a single EUR amount from a form. No rounding, currency substitution
 * or inference that a value like "4500" was intended to mean 45 euros. */
export function formAmount(raw:string) {
  const s=raw.replace(/[\u200B\u200E\u200F\uFEFF\u061C]/g,'').trim();
  const match=/^(?:(€|EURO?)\s*)?([0-9][0-9,. \u00A0\u202F]*?)(?:\s*(€|EURO?))?$/i.exec(s);
  if (!match || (match[1] && match[3])) return '';
  const digits=match[2];
  if (/\s/.test(digits) && !/^\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[.,]\d{1,2})?$/.test(digits)) return '';
  return euro(digits+'€').replace(/^0+(?=\d)/,'');
}
