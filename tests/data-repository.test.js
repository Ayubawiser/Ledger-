import test from 'node:test';
import assert from 'node:assert/strict';
import { repositoryMode, cloudStatus } from '../data/repository.js';

test('repository stays local-only without Firebase environment configuration', async () => {
  assert.equal(repositoryMode(), 'local-only');
  assert.deepEqual(await cloudStatus(), { configured: false, connected: false });
});
