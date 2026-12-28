import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRichHtml, extractPlainText } from './sanitize';
import { calculateTestDurationSeconds, normalizeNegativeMarks } from './quiz-defaults';

test('server-side sanitizeRichHtml strips dangerous tags and all attributes', () => {
  const dirty =
    '<p onclick="alert(1)">Hello <strong>world</strong></p>' +
    '<script>alert("xss")</script>' +
    '<iframe src="https://evil.example"></iframe>' +
    '<svg onload="alert(2)"><circle /></svg>' +
    '<img src="x" onerror="alert(3)">' +
    '<a href="javascript:alert(4)">Click</a>' +
    '<div class="foo">Line 2</div>';

  const clean = sanitizeRichHtml(dirty);
  assert.equal(clean, '<p>Hello <strong>world</strong></p>Click<p>Line 2</p>');
  assert.equal(clean.includes('script'), false);
  assert.equal(clean.includes('iframe'), false);
  assert.equal(clean.includes('svg'), false);
  assert.equal(clean.includes('onerror'), false);
  assert.equal(clean.includes('onclick'), false);
  assert.equal(clean.includes('javascript:'), false);
});

test('server-side sanitizeRichHtml preserves allowed formatting tags and br', () => {
  const input = '<p>Use <em>Article 32</em><br/>for <code>writs</code>.</p>';
  assert.equal(sanitizeRichHtml(input), '<p>Use <em>Article 32</em><br>for <code>writs</code>.</p>');
});

test('extractPlainText collapses tags and whitespace', () => {
  assert.equal(extractPlainText('<p>Hello <b>World</b></p>'), 'Hello World');
});

test('quiz defaults calculate exact duration and normalize 1/3 negative marks', () => {
  assert.equal(calculateTestDurationSeconds(10), 750);
  assert.equal(calculateTestDurationSeconds(0), 0);
  assert.equal(normalizeNegativeMarks(0.3333), 1 / 3);
  assert.equal(normalizeNegativeMarks(0.33), 1 / 3);
  assert.equal(normalizeNegativeMarks(0.25), 0.25);
  assert.equal(normalizeNegativeMarks(-1), 0);
});
