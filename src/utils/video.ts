export type VideoSubmissionMode = 'record' | 'upload';

export interface VideoValidationResult {
  valid: boolean;
  error?: string;
}

export const MAX_VIDEO_SIZE_BYTES = 60 * 1024 * 1024; // 60 MB
export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.webm', '.mov', '.mkv', '.avi', '.m4v'];

export function validateVideoFile(fileName: string, fileType: string, sizeBytes: number): VideoValidationResult {
  const cleanName = (fileName || '').trim().toLowerCase();
  const cleanType = (fileType || '').trim().toLowerCase();
  const hasValidExt = ALLOWED_VIDEO_EXTENSIONS.some((ext) => cleanName.endsWith(ext));
  const hasValidMime = cleanType.startsWith('video/');

  if (!cleanName || (!hasValidExt && !hasValidMime)) {
    return {
      valid: false,
      error: 'Please select a valid video file (MP4, WebM, MOV, MKV, or AVI).',
    };
  }

  if (sizeBytes <= 0) {
    return {
      valid: false,
      error: 'Selected video file is empty.',
    };
  }

  if (sizeBytes > MAX_VIDEO_SIZE_BYTES) {
    return {
      valid: false,
      error: 'Video file exceeds the 60 MB limit. Please upload a shorter or compressed video.',
    };
  }

  return { valid: true };
}

export function canSubmitVideo(
  mode: VideoSubmissionMode,
  recordedSizeBytes: number,
  uploadedFileName: string | null | undefined,
  uploadedSizeBytes: number
): boolean {
  if (mode === 'record') {
    return recordedSizeBytes > 0;
  }
  return Boolean(uploadedFileName && uploadedSizeBytes > 0);
}

export function formatVideoDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSizeMb(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return '0.0 MB';
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isPlayableVideoUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('/api/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('data:video/') ||
    trimmed.startsWith('blob:')
  );
}
