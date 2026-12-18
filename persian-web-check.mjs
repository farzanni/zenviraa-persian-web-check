/*
 * Persian Web Check — standalone HTML checks.
 * SPDX-License-Identifier: MIT
 * Copyright (c) Zenviraa
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */

function attributes(tag) {
  const result = {};
  const pattern = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  for (const match of tag.replace(/^<\/?[^\s>]+/, '').matchAll(pattern)) {
    result[match[1].toLowerCase()] ??= match[2] ?? match[3] ?? match[4] ?? '';
  }
  return result;
}

export function inspectHtml(html, {url, status = 200, robotsHeader = ''} = {}) {
  const markup = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '');
  const tags = name => [...markup.matchAll(new RegExp('<' + name + '\\b[^>]*>', 'gi'))].map(m => attributes(m[0]));
  const doc = tags('html')[0] || {};
  const metas = tags('meta');
  const meta = name => metas.filter(m => m.name?.toLowerCase() === name).map(m => m.content || '').join(', ');
  const canonical = tags('link').filter(l => (l.rel || '').toLowerCase().split(/\s+/).includes('canonical'));
  const title = markup.match(/<title\b[^>]*>([\s\S]*?)<\/title\s*>/i)?.[1]?.trim() || '';
  const validCanonical = canonical.length === 1 && (() => {
    try { return ['http:', 'https:'].includes(new URL(canonical[0].href).protocol); }
    catch { return false; }
  })();
  const checks = [
    ['http', status === null ? null : status === 200, 'Final HTTP response is 200.'],
    ['language', /^fa(?:-|$)/i.test(doc.lang || ''), 'The document declares Persian with lang="fa".'],
    ['direction', (doc.dir || '').toLowerCase() === 'rtl', 'The document declares right-to-left direction.'],
    ['charset', metas.some(m => /^utf-8$/i.test(m.charset || '') || /charset\s*=\s*utf-8/i.test(m.content || '')), 'The markup declares UTF-8.'],
    ['viewport', /width\s*=\s*device-width/i.test(meta('viewport')), 'The viewport uses device width.'],
    ['title', Boolean(title), 'The HTML contains a nonempty title.'],
    ['description', Boolean(meta('description').trim()), 'The HTML contains a meta description.'],
    ['canonical', Boolean(validCanonical), 'Exactly one absolute HTTP(S) canonical is present.'],
    ['indexing', !/(?:^|[\s,:])(?:noindex|none)(?:$|[\s,])/i.test(meta('robots') + ',' + meta('googlebot') + ',' + robotsHeader), 'No generic or Googlebot noindex directive was found.'],
    ['heading', tags('h1').length === 1, 'The HTML contains one H1.']
  ].map(([id, pass, description]) => ({id, pass, description}));
  return {url, status, checks, limitations:'Static HTML only. Review rendered layout, accessibility, robots.txt and search indexing separately.'};
}

export async function inspectUrl(value) {
  const url = new URL(value);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw new Error('Use an HTTP(S) URL without credentials.');
  const response = await fetch(url, {signal: AbortSignal.timeout(20000), headers: {accept:'text/html'}});
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Empty response body.');
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done, value: chunk} = await reader.read();
      if (done) break;
      size += chunk.length;
      if (size > 2_000_000) throw new Error('Response exceeds the 2 MB limit.');
      chunks.push(chunk);
    }
  } finally { await reader.cancel().catch(() => {}); }
  return inspectHtml(Buffer.concat(chunks).toString('utf8'), {url:response.url, status:response.status, robotsHeader:response.headers.get('x-robots-tag') || ''});
}

if (typeof process !== 'undefined' && process.versions?.node && process.argv[1]) {
 const {pathToFileURL} = await import('node:url');
 if (pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    if (!process.argv[2]) throw new Error('Usage: node persian-web-check.mjs https://example.com/');
    const result = await inspectUrl(process.argv[2]);
    console.log(JSON.stringify(result, null, 2));
    if (result.checks.some(check => !check.pass)) process.exitCode = 1;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
 }
}
