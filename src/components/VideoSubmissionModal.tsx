import React, { useEffect, useRef, useState } from 'react';
import {
  Video,
  Upload,
  Circle,
  Square,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  X,
  FileVideo,
  Camera,
} from 'lucide-react';
import { Application } from '../types';
import {
  VideoSubmissionMode,
  validateVideoFile,
  canSubmitVideo,
  formatVideoDuration,
  formatFileSizeMb,
} from '../utils/video';

export interface VideoSubmitPayload {
  videoSubmissionMode: VideoSubmissionMode;
  videoFileName: string;
  videoMimeType: string;
  videoDataBase64: string;
  durationSec: number;
}

interface VideoSubmissionModalProps {
  app: Application;
  jobTitle?: string;
  initialMode?: VideoSubmissionMode;
  onClose: () => void;
  onSubmit: (payload: VideoSubmitPayload) => Promise<void>;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read video data'));
    reader.readAsDataURL(blob);
  });
}

export const VideoSubmissionModal: React.FC<VideoSubmissionModalProps> = ({
  app,
  jobTitle,
  initialMode = 'record',
  onClose,
  onSubmit,
}) => {
  const [mode, setMode] = useState<VideoSubmissionMode>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Live recording state
  const [cameraActive, setCameraActive] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedPreviewUrl, setRecordedPreviewUrl] = useState<string>('');
  const [recordedDurationSec, setRecordedDurationSec] = useState<number>(0);

  // Upload file state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string>('');
  const [uploadedDurationSec, setUploadedDurationSec] = useState<number>(0);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore cleanup stop errors
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (liveVideoRef.current) {
      liveVideoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      stopCameraStream();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
    };
  }, [recordedPreviewUrl]);

  useEffect(() => {
    return () => {
      if (uploadedPreviewUrl) URL.revokeObjectURL(uploadedPreviewUrl);
    };
  }, [uploadedPreviewUrl]);

  useEffect(() => {
    if (cameraActive && streamRef.current && liveVideoRef.current) {
      liveVideoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive]);

  const handleModeChange = (nextMode: VideoSubmissionMode) => {
    setErrorMsg('');
    if (nextMode !== 'record') {
      stopCameraStream();
    }
    setMode(nextMode);
  };

  const startCamera = async (): Promise<MediaStream | null> => {
    setErrorMsg('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg('Live camera recording is not supported in this browser. Switch to the Upload Video option to upload a recorded file.');
      return null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      streamRef.current = stream;
      setCameraActive(true);
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
      }
      return stream;
    } catch {
      setErrorMsg('Camera or microphone permission was unavailable or denied. You can allow camera access or switch to Upload Video.');
      return null;
    }
  };

  const handleStartRecording = async () => {
    setErrorMsg('');
    if (recordedPreviewUrl) {
      URL.revokeObjectURL(recordedPreviewUrl);
      setRecordedPreviewUrl('');
    }
    setRecordedBlob(null);
    setRecordedDurationSec(0);
    setElapsedSec(0);

    const stream = streamRef.current || (await startCamera());
    if (!stream) return;

    try {
      const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
        ? 'video/webm;codecs=vp8,opus'
        : MediaRecorder.isTypeSupported('video/webm')
        ? 'video/webm'
        : '';
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || 'video/webm';
        const finalBlob = new Blob(chunksRef.current, { type: mimeType });
        const secs = Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
        const previewUrl = URL.createObjectURL(finalBlob);
        setRecordedBlob(finalBlob);
        setRecordedDurationSec(secs);
        setRecordedPreviewUrl(previewUrl);
        stopCameraStream();
      };

      mediaRecorderRef.current = recorder;
      startTimeRef.current = Date.now();
      recorder.start(250);
      setIsRecording(true);
      timerRef.current = window.setInterval(() => {
        const secs = Math.round((Date.now() - startTimeRef.current) / 1000);
        setElapsedSec(secs);
      }, 500);
    } catch {
      setErrorMsg('Could not initialize video recorder. Please try uploading a pre-recorded video instead.');
    }
  };

  const handleStopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg('');
    const file = e.target.files?.[0];
    if (!file) return;

    const validation = validateVideoFile(file.name, file.type, file.size);
    if (!validation.valid) {
      setErrorMsg(validation.error || 'Invalid video file.');
      setUploadedFile(null);
      if (uploadedPreviewUrl) {
        URL.revokeObjectURL(uploadedPreviewUrl);
        setUploadedPreviewUrl('');
      }
      return;
    }

    if (uploadedPreviewUrl) {
      URL.revokeObjectURL(uploadedPreviewUrl);
    }
    setUploadedFile(file);
    setUploadedPreviewUrl(URL.createObjectURL(file));
    setUploadedDurationSec(30);
  };

  const readyToSubmit = canSubmitVideo(
    mode,
    recordedBlob?.size || 0,
    uploadedFile?.name,
    uploadedFile?.size || 0
  );

  const handleFinalSubmit = async () => {
    if (!readyToSubmit || submitting) return;
    setErrorMsg('');
    setSubmitting(true);
    try {
      if (mode === 'record' && recordedBlob) {
        const base64 = await blobToDataUrl(recordedBlob);
        await onSubmit({
          videoSubmissionMode: 'record',
          videoFileName: `live_interview_${app.id}.webm`,
          videoMimeType: recordedBlob.type || 'video/webm',
          videoDataBase64: base64,
          durationSec: Math.max(1, recordedDurationSec || elapsedSec || 30),
        });
      } else if (mode === 'upload' && uploadedFile) {
        const base64 = await blobToDataUrl(uploadedFile);
        await onSubmit({
          videoSubmissionMode: 'upload',
          videoFileName: uploadedFile.name,
          videoMimeType: uploadedFile.type || 'video/mp4',
          videoDataBase64: base64,
          durationSec: Math.max(1, uploadedDurationSec || 30),
        });
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to upload video submission. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100">Step 6: Video Interview Submission</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {jobTitle ? `${jobTitle} · ` : ''}Record live using your camera or upload an introduction video (30–60s recommended).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher Tabs: Live Record vs Upload Video */}
        <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={() => handleModeChange('record')}
            className={`py-2.5 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'record'
                ? 'bg-white dark:bg-slate-900 text-[#262467] dark:text-white shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Live Record</span>
          </button>
          <button
            type="button"
            onClick={() => handleModeChange('upload')}
            className={`py-2.5 px-4 rounded-lg text-sm font-semibold flex items-center justify-center gap-2 transition ${
              mode === 'upload'
                ? 'bg-white dark:bg-slate-900 text-[#0b7d7c] dark:text-teal-400 shadow-sm border border-slate-200 dark:border-slate-700'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>Upload Video File</span>
          </button>
        </div>

        {errorMsg && (
          <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-xl p-3.5 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <div>{errorMsg}</div>
              {mode === 'record' && (
                <button
                  type="button"
                  onClick={() => handleModeChange('upload')}
                  className="text-[#0b7d7c] dark:text-teal-400 font-semibold underline"
                >
                  Switch to Upload Video File instead
                </button>
              )}
            </div>
          </div>
        )}

        {/* LIVE RECORD PANEL */}
        {mode === 'record' && (
          <div className="space-y-4">
            <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden aspect-video flex flex-col items-center justify-center relative">
              {recordedPreviewUrl ? (
                <video
                  controls
                  src={recordedPreviewUrl}
                  className="w-full h-full object-contain bg-black"
                />
              ) : cameraActive ? (
                <>
                  <video
                    ref={liveVideoRef}
                    autoPlay
                    muted
                    playsInline
                    className="w-full h-full object-cover"
                  />
                  {isRecording && (
                    <div className="absolute top-3 left-3 bg-rose-600 text-white px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 shadow">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      <span>REC {formatVideoDuration(elapsedSec)}</span>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center p-6 space-y-2 text-slate-300">
                  <Video className="w-10 h-10 text-teal-400 mx-auto" />
                  <div className="text-sm font-semibold">Camera preview is ready to start</div>
                  <div className="text-xs text-slate-400">
                    Click &ldquo;Start Recording&rdquo; to capture your live video introduction.
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              {recordedBlob ? (
                <div className="flex items-center justify-between w-full gap-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-2.5">
                  <div className="flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      Live recording ready ({formatVideoDuration(recordedDurationSec)} · {formatFileSizeMb(recordedBlob.size)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (recordedPreviewUrl) URL.revokeObjectURL(recordedPreviewUrl);
                      setRecordedBlob(null);
                      setRecordedPreviewUrl('');
                      setRecordedDurationSec(0);
                      setElapsedSec(0);
                    }}
                    className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Re-record</span>
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2 w-full justify-center">
                  {!cameraActive && !isRecording && (
                    <button
                      type="button"
                      onClick={startCamera}
                      className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Camera className="w-4 h-4" />
                      <span>Preview Camera</span>
                    </button>
                  )}

                  {!isRecording ? (
                    <button
                      type="button"
                      onClick={handleStartRecording}
                      className="bg-rose-600 hover:bg-rose-500 text-white px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
                    >
                      <Circle className="w-3.5 h-3.5 fill-current" />
                      <span>Start Recording</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleStopRecording}
                      className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2"
                    >
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop Recording ({formatVideoDuration(elapsedSec)})</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}

        {/* UPLOAD VIDEO PANEL */}
        {mode === 'upload' && (
          <div className="space-y-4">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/webm,video/quicktime,video/x-msvideo,.mp4,.webm,.mov,.mkv,.avi"
              onChange={handleFileSelected}
              className="hidden"
              data-testid="video-upload-input"
            />

            {!uploadedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-[#0b7d7c] hover:bg-[#0b7d7c]/5 rounded-xl p-8 text-center cursor-pointer transition space-y-2.5"
              >
                <div className="w-12 h-12 rounded-full bg-[#0b7d7c]/10 border border-[#0b7d7c]/25 text-[#0b7d7c] dark:text-teal-400 flex items-center justify-center mx-auto">
                  <Upload className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Choose a video file to upload</div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  MP4, WebM, MOV, MKV, or AVI up to 60 MB
                </p>
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    fileInputRef.current?.click();
                  }}
                  className="bg-[#0b7d7c] hover:bg-[#096463] text-white px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 mt-1"
                >
                  <FileVideo className="w-4 h-4" />
                  <span>Browse Video File</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="bg-slate-950 border border-slate-800 rounded-xl overflow-hidden aspect-video flex items-center justify-center">
                  <video
                    controls
                    src={uploadedPreviewUrl}
                    onLoadedMetadata={(ev) => {
                      const dur = (ev.currentTarget as HTMLVideoElement).duration;
                      if (Number.isFinite(dur) && dur > 0) {
                        setUploadedDurationSec(Math.round(dur));
                      }
                    }}
                    className="w-full h-full object-contain bg-black"
                  />
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-emerald-900 dark:text-emerald-200 font-medium">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span className="truncate max-w-xs">{uploadedFile.name}</span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      ({formatFileSizeMb(uploadedFile.size)} · {formatVideoDuration(uploadedDurationSec)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3 py-1.5 rounded-lg text-xs font-semibold"
                  >
                    Change File
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-4 py-2 rounded-xl text-sm font-medium disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!readyToSubmit || submitting}
            onClick={handleFinalSubmit}
            className="bg-[#262467] hover:bg-[#1b194d] disabled:bg-slate-300 dark:disabled:bg-slate-700 disabled:text-slate-500 text-white px-6 py-2 rounded-xl text-sm font-semibold transition"
          >
            {submitting ? 'Uploading & Submitting...' : 'Submit Video Interview'}
          </button>
        </div>
      </div>
    </div>
  );
};
