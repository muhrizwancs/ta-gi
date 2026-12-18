import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeThemeMode, resolveEffectiveTheme } from './theme';

test('normalizeThemeMode defaults unknown values to system', () => {
  assert.equal(normalizeThemeMode(null), 'system');
  assert.equal(normalizeThemeMode(undefined), 'system');
  assert.equal(normalizeThemeMode('sepia'), 'system');
  assert.equal(normalizeThemeMode('light'), 'light');
  assert.equal(normalizeThemeMode('dark'), 'dark');
  assert.equal(normalizeThemeMode('system'), 'system');
});

test('resolveEffectiveTheme follows system preference when mode is system', () => {
  assert.equal(resolveEffectiveTheme('system', true), 'dark');
  assert.equal(resolveEffectiveTheme('system', false), 'light');
  assert.equal(resolveEffectiveTheme('light', true), 'light');
  assert.equal(resolveEffectiveTheme('dark', false), 'dark');
});
