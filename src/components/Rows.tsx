import React from 'react';
import { ChevronRight, Download } from 'lucide-react';
import type { DlState, Episode, PlaylistStub, VideoStub } from '../data/models';
import { isAiCaption } from '../data/models';
import { bnDigits, displayTitle, storyByline, type SeriesStory } from '../data/stories';
import { estimateBytes, fmtSize, fmtTime } from '../data/api';
import { CcBadge, DeleteChip, SizeLabel, SplitPlayButton } from './Components';
import { WavySpinner } from './Icons';
import { Thumb } from './Thumb';

export interface RowEnv {
  downloads: Record<string, DlState>;
  libraryById: Record<string, Episode>;
  captions: Record<string, boolean>;
  bundledIds: Set<string>;
  thumbUrls: Record<string, string>;
  playingId: string | null;
  isPlaying: boolean;
  positionMs: number;
  compact: boolean;
  getSavedPosition: (id: string) => number;
  isCompleted: (id: string) => boolean;
}

function segmentedClass(index: number, count: number): string {
  if (count <= 1) return 'seg-single';
  if (index === 0) return 'seg-first';
  if (index === count - 1) return 'seg-last';
  return 'seg-item';
}

function playLabel(durationSec: number, savedMs: number): string {
  const leftMin = Math.max(1, Math.floor((durationSec * 1000 - savedMs) / 60_000));
  const h = Math.floor(leftMin / 60);
  const m = leftMin % 60;
  const t = h > 0 ? `${h}h ${m}m` : `${m} min`;
  return savedMs > 5000 ? `${t} left` : t;
}

export const SeriesRow: React.FC<{
  series: SeriesStory;
  env: RowEnv;
  index: number;
  count: number;
  onOpen: () => void;
}> = ({ series, env, index, count, onOpen }) => {
  const have = series.parts.filter((p) => Boolean(env.libraryById[p.video.id])).length;
  const totalMin = Math.floor(series.parts.reduce((acc, p) => acc + p.video.durationSec, 0) / 60);
  const maxTotal = Math.max(
    series.parts.length,
    ...series.parts.map((p) => p.total ?? 0),
  );
  const partsText =
    maxTotal > series.parts.length
      ? `${bnDigits(series.parts.length)} পর্ব (মোট ${bnDigits(maxTotal)})`
      : `${bnDigits(series.parts.length)} পর্ব`;

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`w-full text-left px-4 py-3.5 transition-colors hover:brightness-[0.98] dark:hover:brightness-[1.06] cursor-pointer flex items-center gap-3 ${segmentedClass(index, count)}`}
      style={{
        backgroundColor: 'var(--md-surface-container-high)',
        color: 'var(--md-on-surface)',
      }}
    >
      <div className="flex-1 min-w-0">
        <div
          className="text-xs mb-1 tabular-nums"
          style={{ color: 'var(--md-on-surface-variant)' }}
        >
          {partsText} &bull; {bnDigits(totalMin)} মিনিট
        </div>
        <div className="flex items-center gap-4">
          <div className="font-chunky text-base leading-snug line-clamp-3 flex-1 min-w-0">
            {series.title}
          </div>
          <Thumb
            src={series.parts[0]?.video.thumb}
            className="w-24 sm:w-28 aspect-video"
            roundedClass="rounded-xl"
          />
        </div>
        {have > 0 && (
          <div className="text-xs mt-1.5" style={{ color: 'var(--md-primary)' }}>
            {bnDigits(have)}টি ডাউনলোড করা
          </div>
        )}
      </div>
      <ChevronRight className="w-5 h-5 shrink-0 opacity-60" aria-hidden="true" />
    </button>
  );
};

export const EpisodeRow: React.FC<{
  video: VideoStub;
  title: string;
  tag: string | null;
  playlist: PlaylistStub;
  env: RowEnv;
  index: number;
  count: number;
  onPlay: (video: VideoStub, playlist: PlaylistStub) => void;
  onDownload: (video: VideoStub, playlist: PlaylistStub) => void;
  onDelete: (ep: Episode) => void;
}> = ({ video, title, tag, playlist, env, index, count, onPlay, onDownload, onDelete }) => {
  const dl = env.downloads[video.id];
  const ep = env.libraryById[video.id];
  const downloaded = Boolean(ep);
  const current = env.playingId === video.id;
  const totalMs = Math.max(1, video.durationSec * 1000);
  const completed = !(current && env.isPlaying) && env.isCompleted(video.id);
  const posMs = current ? env.positionMs : env.getSavedPosition(video.id);
  const shownMs = completed ? totalMs : posMs;

  const ccLabel = ep
    ? !ep.hasCaptions
      ? null
      : isAiCaption(ep.captionLang)
        ? 'AI CC'
        : 'CC'
    : env.captions[video.id] === true
      ? 'CC'
      : env.bundledIds.has(video.id)
        ? 'AI CC'
        : null;

  const isDownloading = !downloaded && dl && !dl.error;
  const metaText = [tag, fmtTime(video.durationSec * 1000)].filter(Boolean).join(' \u2022 ');

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onPlay(video, playlist)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPlay(video, playlist);
        }
      }}
      className={`w-full text-left px-4 py-3.5 transition-colors hover:brightness-[0.98] dark:hover:brightness-[1.06] cursor-pointer ${segmentedClass(index, count)}`}
      style={{
        backgroundColor: 'var(--md-surface-container-high)',
        color: 'var(--md-on-surface)',
      }}
    >
      <div className="flex items-center gap-2 mb-1.5">
        {ccLabel && <CcBadge label={ccLabel} />}
        <span className="text-xs tabular-nums" style={{ color: 'var(--md-on-surface-variant)' }}>
          {metaText}
        </span>
      </div>

      <div className="flex items-center gap-4">
        <div className="font-chunky text-base leading-snug line-clamp-3 flex-1 min-w-0">
          {title}
        </div>
        <Thumb
          src={ep?.thumb || video.thumb}
          localObjectUrl={env.thumbUrls[video.id]}
          className="w-24 sm:w-28 aspect-video"
          roundedClass="rounded-xl"
        />
      </div>

      {dl?.error && (
        <div className="text-xs mt-2" style={{ color: 'var(--md-error)' }}>
          Failed: {dl.error}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 mt-3">
        {isDownloading ? (
          <div className="flex items-center gap-3 h-10">
            <WavySpinner progress={dl.progress} size={30} />
            <span className="text-sm font-medium" style={{ color: 'var(--md-on-surface)' }}>
              {dl.stage}
            </span>
          </div>
        ) : (
          <SplitPlayButton
            fraction={shownMs / totalMs}
            active={current}
            playing={env.isPlaying}
            completed={completed}
            hasError={Boolean(dl?.error)}
            label={completed ? 'Completed' : dl?.error ? 'Retry' : playLabel(video.durationSec, posMs)}
            onClick={(e) => {
              e.stopPropagation();
              if (dl?.error) {
                onDownload(video, playlist);
              } else {
                onPlay(video, playlist);
              }
            }}
          />
        )}

        <div className="flex items-center gap-2 shrink-0">
          {ep ? (
            <>
              <DeleteChip
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(ep);
                }}
              />
              <SizeLabel text={fmtSize(ep.audioSize)} />
            </>
          ) : (
            <>
              {!isDownloading && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDownload(video, playlist);
                  }}
                  title="Download audio & captions for offline listening"
                  aria-label="Download episode"
                  className="inline-flex items-center justify-center h-9 w-9 rounded-full cursor-pointer transition-transform active:scale-95"
                  style={{
                    backgroundColor: 'var(--md-surface-container-highest)',
                    color: 'var(--md-on-surface)',
                  }}
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
              <SizeLabel text={`~${fmtSize(estimateBytes(video.durationSec, env.compact))}`} />
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export const ContinueRow: React.FC<{
  episode: Episode;
  env: RowEnv;
  index: number;
  count: number;
  onPlay: (id: string) => void;
  onOpen: () => void;
}> = ({ episode, env, index, count, onPlay, onOpen }) => {
  const current = env.playingId === episode.id;
  const totalMs = Math.max(1, episode.durationSec * 1000);
  const completed = !(current && env.isPlaying) && env.isCompleted(episode.id);
  const posMs = current ? env.positionMs : env.getSavedPosition(episode.id);
  const shownMs = completed ? totalMs : posMs;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className={`w-full text-left px-4 py-3.5 transition-colors hover:brightness-[0.98] dark:hover:brightness-[1.06] cursor-pointer ${segmentedClass(index, count)}`}
      style={{
        backgroundColor: 'var(--md-surface-container-high)',
        color: 'var(--md-on-surface)',
      }}
    >
      <div
        className="text-xs truncate mb-1.5"
        style={{ color: 'var(--md-on-surface-variant)' }}
      >
        {storyByline(episode.title, episode.playlist, episode.channel)}
      </div>
      <div className="flex items-center gap-4">
        <div className="font-chunky text-base leading-snug line-clamp-2 flex-1 min-w-0">
          {displayTitle(episode.title)}
        </div>
        <Thumb
          src={episode.thumb}
          localObjectUrl={env.thumbUrls[episode.id]}
          className="w-24 sm:w-28 aspect-video"
          roundedClass="rounded-xl"
        />
      </div>
      <div className="mt-3">
        <SplitPlayButton
          fraction={shownMs / totalMs}
          active={current}
          playing={env.isPlaying}
          completed={completed}
          hasError={false}
          label={completed ? 'Completed' : playLabel(episode.durationSec, posMs)}
          onClick={(e) => {
            e.stopPropagation();
            onPlay(episode.id);
          }}
        />
      </div>
    </div>
  );
};
