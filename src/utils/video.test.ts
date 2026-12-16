import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateVideoFile,
  canSubmitVideo,
  formatVideoDuration,
  isPlayableVideoUrl,
} from './video';

test('validateVideoFile accepts supported video formats and rejects invalid files or oversized uploads', () => {
  assert.deepEqual(validateVideoFile('intro.mp4', 'video/mp4', 1024 * 500), { valid: true });
  assert.deepEqual(validateVideoFile('clip.MOV', '', 2 * 1024 * 1024), { valid: true });

  const badType = validateVideoFile('resume.pdf', 'application/pdf', 1024);
  assert.equal(badType.valid, false);

  const emptyFile = validateVideoFile('intro.webm', 'video/webm', 0);
  assert.equal(emptyFile.valid, false);

  const oversized = validateVideoFile('huge.mp4', 'video/mp4', 75 * 1024 * 1024);
  assert.equal(oversized.valid, false);
});

test('canSubmitVideo requires an actual recorded blob or uploaded file and never submits empty', () => {
  // Switching to upload tab with no file chosen MUST NOT allow submission
  assert.equal(canSubmitVideo('upload', 0, null, 0), false);
  assert.equal(canSubmitVideo('upload', 5000, '', 0), false);
  assert.equal(canSubmitVideo('upload', 0, 'candidate_intro.mp4', 250000), true);

  // Live record mode requires recorded blob bytes > 0
  assert.equal(canSubmitVideo('record', 0, 'candidate_intro.mp4', 250000), false);
  assert.equal(canSubmitVideo('record', 120000, null, 0), true);
});

test('formatVideoDuration and isPlayableVideoUrl format and detect streams properly', () => {
  assert.equal(formatVideoDuration(0), '00:00');
  assert.equal(formatVideoDuration(45), '00:45');
  assert.equal(formatVideoDuration(75), '01:15');

  assert.equal(isPlayableVideoUrl('/api/applications/app-1/video?t=123'), true);
  assert.equal(isPlayableVideoUrl('webcam_recorded_interview_45s.webm'), false);
});
