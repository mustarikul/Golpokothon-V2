/** One timed caption line. s/e are start/end in milliseconds. */
export interface Cue {
  s: number;
  e: number;
  t: string;
}

/** A downloaded episode persisted in IndexedDB next to its audio blob, thumb blob, and captions. */
export interface Episode {
  id: string;
  title: string;
  channel: string;
  durationSec: number;
  thumb: string | null;
  audioMime: string;
  audioSize: number;
  hasCaptions: boolean;
  captionLang: string | null;
  downloadedAt: number;
  playlist: string | null;
  playlistUrl: string | null;
  hasLocalThumb: boolean;
  /** Native Android filesystem path when downloaded inside the Capacitor APK. */
  localAudioPath?: string | null;
}

/** Lightweight listening history entry tracked for both streamed and offline episodes. */
export interface HistoryEntry {
  id: string;
  title: string;
  channel: string;
  playlist: string | null;
  playlistUrl: string | null;
  durationSec: number;
  thumb: string | null;
  positionMs: number;
  completed: boolean;
  lastPlayedAt: number;
}

export interface PlaylistStub {
  url: string;
  name: string;
  count: number;
  thumb: string | null;
}

export interface VideoStub {
  id: string;
  url: string;
  title: string;
  durationSec: number;
  thumb: string | null;
  uploader: string;
}

export interface DlState {
  progress: number | null;
  stage: string;
  error?: string | null;
}

export type Load<T> =
  | { kind: 'loading' }
  | { kind: 'ok'; value: T }
  | { kind: 'err'; message: string };

export interface ReleaseInfo {
  version: string;
  title: string;
  notes: string;
  apkUrl: string;
  sizeBytes: number;
  pageUrl: string;
}

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'upToDate' }
  | { kind: 'available'; info: ReleaseInfo }
  | { kind: 'failed'; info: ReleaseInfo | null; message: string };

export const APP_VERSION = '0.12.3';
export const UPDATE_REPO = 'mustarikul/Golpokothon-V2';
export const AI_CAPTION_LANG = 'bn (AI)';

export function isAiCaption(lang: string | null | undefined): boolean {
  return Boolean(lang && lang.includes('AI'));
}
