import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {inspectHtml,inspectUrl} from './persian-web-check.mjs';

test('sample HTML passes static checks',async()=>{
  const html=await readFile(new URL('./example.html',import.meta.url),'utf8');
  const result=inspectHtml(html,{status:null});
  assert.equal(result.checks.find(c=>c.id==='http').pass,null);
  assert.ok(result.checks.filter(c=>c.id!=='http').every(c=>c.pass));
});
test('noindex and missing direction are reported',()=>{
  const result=inspectHtml('<html lang="fa"><head><meta name="robots" content="noindex"></head></html>');
  assert.equal(result.checks.find(c=>c.id==='indexing').pass,false);
  assert.equal(result.checks.find(c=>c.id==='direction').pass,false);
});
test('non-HTTP URLs are rejected',async()=>{
  await assert.rejects(inspectUrl('file:///example.html'));
});
