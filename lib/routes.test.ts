import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAddQuestionUrl,
  buildAttemptResultUrl,
  buildAttemptSolutionsUrl,
  buildTopicsUrl,
  isNavItemActive,
  parseSolutionFilter,
  parseSolutionIndex,
} from './routes';

test('buildTopicsUrl includes only provided query params', () => {
  assert.equal(buildTopicsUrl(), '/topics');
  assert.equal(buildTopicsUrl({ topicId: 't1' }), '/topics?topicId=t1');
  assert.equal(
    buildTopicsUrl({ topicId: 't1', subtopicId: 's1' }),
    '/topics?topicId=t1&subtopicId=s1'
  );
});

test('buildAddQuestionUrl encodes edit and default taxonomy params', () => {
  assert.equal(buildAddQuestionUrl(), '/add-question');
  assert.equal(buildAddQuestionUrl({ editId: 'q1' }), '/add-question?edit=q1');
  assert.equal(
    buildAddQuestionUrl({ topicId: 't1', subtopicId: 's2' }),
    '/add-question?topicId=t1&subtopicId=s2'
  );
});

test('attempt result and solution URL builders encode IDs and omit defaults', () => {
  assert.equal(buildAttemptResultUrl('abc-123'), '/attempts/abc-123');
  assert.equal(buildAttemptSolutionsUrl('abc-123'), '/attempts/abc-123/solutions');
  assert.equal(
    buildAttemptSolutionsUrl('abc-123', { filter: 'all', index: 0 }),
    '/attempts/abc-123/solutions'
  );
  assert.equal(
    buildAttemptSolutionsUrl('abc-123', { filter: 'wrong', index: 3 }),
    '/attempts/abc-123/solutions?filter=wrong&index=3'
  );
});

test('solution filter and index parsers handle invalid values safely', () => {
  assert.equal(parseSolutionFilter('correct'), 'correct');
  assert.equal(parseSolutionFilter('wrong'), 'wrong');
  assert.equal(parseSolutionFilter('unattempted'), 'unattempted');
  assert.equal(parseSolutionFilter('invalid'), 'all');
  assert.equal(parseSolutionIndex('4'), 4);
  assert.equal(parseSolutionIndex('-2'), 0);
  assert.equal(parseSolutionIndex('abc'), 0);
});

test('isNavItemActive highlights History for nested attempt routes', () => {
  assert.equal(isNavItemActive('/', '/'), true);
  assert.equal(isNavItemActive('/topics', '/'), false);
  assert.equal(isNavItemActive('/topics', '/topics'), true);
  assert.equal(isNavItemActive('/attempts/123', '/history'), true);
  assert.equal(isNavItemActive('/attempts/123/solutions', '/history'), true);
  assert.equal(isNavItemActive('/analytics', '/history'), false);
});
