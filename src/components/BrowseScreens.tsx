import React, { useMemo } from 'react';
import { ArrowLeft, RefreshCw, Settings } from 'lucide-react';
import type { Episode, Load, PlaylistStub, VideoStub } from '../data/models';
import { ChannelId } from '../data/channels';
import { groupStories, sortedByName, type SeriesStory } from '../data/stories';
import { usableSaved } from '../data/api';
import { DownloadAllButton, ErrorBox, SectionTitle } from './Components';
import { ContainedLoader } from './Icons';
import { ContinueRow, EpisodeRow, SeriesRow, type RowEnv } from './Rows';
import { Thumb } from './Thumb';

export const HomeScreen: React.FC<{
  channel: ChannelId;
  greeting: string;
  state: Load<PlaylistStub[]>;
  refreshing: boolean;
  library: Episode[];
  env: RowEnv;
  getLastPlayed: (id: string) => number;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onOpenPlaylist: (p: PlaylistStub) => void;
  onPlayEpisodeId: (id: string) => void;
  onOpenEpisodeLocation: (ep: Episode, playlist: PlaylistStub) => void;
}> = ({
  channel,
  greeting,
  state,
  refreshing,
  library,
  env,
  getLastPlayed,
  onRefresh,
  onOpenSettings,
  onOpenPlaylist,
  onPlayEpisodeId,
  onOpenEpisodeLocation,
}) => {
  const sortedPlaylists = useMemo(
    () => (state.kind === 'ok' ? sortedByName(state.value, (p) => p.name) : []),
    [state],
  );

  const inProgress = useMemo(() => {
    if (state.kind !== 'ok') return [];
    const urls = new Set(state.value.map((p) => p.url));
    return library
      .filter(
        (ep) =>
          ep.playlistUrl &&
          urls.has(ep.playlistUrl) &&
          (ep.id === env.playingId ||
            usableSaved(env.getSavedPosition(ep.id), ep.durationSec) > 0),
      )
      .sort((a, b) => getLastPlayed(b.id) - getLastPlayed(a.id))
      .slice(0, 3);
  }, [state, library, env, getLastPlayed]);

  return (
    <div className="flex flex-col h-full">
      <header
        className="sticky top-0 z-20 flex items-center justify-between px-4 h-16 shrink-0"
        style={{ backgroundColor: 'var(--md-surface)' }}
      >
        <div className="w-20 shrink-0" aria-hidden="true" />
        <h1 className="font-chunky text-lg sm:text-xl truncate text-center flex-1 px-2">
          {greeting}
        </h1>
        <div className="w-20 flex items-center justify-end gap-1 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh playlists"
            title="Refresh"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors disabled:opacity-50"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'm3-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings"
            title="Settings"
            className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: 'var(--md-surface-container)',
              color: 'var(--md-on-surface)',
            }}
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="max-w-6xl mx-auto">
          {state.kind === 'loading' && (
            <div className="flex items-center justify-center py-28">
              <ContainedLoader size={64} />
            </div>
          )}

          {state.kind === 'err' && <ErrorBox message={state.message} onRetry={onRefresh} />}

          {state.kind === 'ok' && (
            <>
              {inProgress.length > 0 && (
                <section className="mb-2">
                  <SectionTitle title="Continue listening" />
                  <div className="flex flex-col gap-[3px]">
                    {inProgress.map((ep, i) => (
                      <ContinueRow
                        key={ep.id}
                        episode={ep}
                        env={env}
                        index={i}
                        count={inProgress.length}
                        onPlay={onPlayEpisodeId}
                        onOpen={() => {
                          const p = state.value.find((pl) => pl.url === ep.playlistUrl);
                          if (p) onOpenEpisodeLocation(ep, p);
                        }}
                      />
                    ))}
                  </div>
                </section>
              )}

              <section>
                <SectionTitle title={channel === ChannelId.LONG ? 'Writers & series' : 'Playlists'} />
                {sortedPlaylists.length === 0 ? (
                  <p
                    className="text-sm py-12 text-center"
                    style={{ color: 'var(--md-on-surface-variant)' }}
                  >
                    No playlists found on this channel.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                    {sortedPlaylists.map((p) => (
                      <button
                        key={p.url}
                        type="button"
                        onClick={() => onOpenPlaylist(p)}
                        className="text-left p-2 rounded-2xl cursor-pointer transition-colors hover:bg-black/[0.04] dark:hover:bg-white/[0.06] flex flex-col"
                      >
                        <Thumb
                          src={p.thumb}
                          alt={p.name}
                          className="w-full aspect-video"
                          roundedClass="rounded-2xl"
                        />
                        <div className="font-chunky text-sm leading-snug mt-2 line-clamp-2">
                          {p.name}
                        </div>
                        {p.count > 0 && (
                          <div
                            className="text-xs mt-0.5 tabular-nums"
                            style={{ color: 'var(--md-on-surface-variant)' }}
                          >
                            {p.count} videos
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export const PlaylistScreen: React.FC<{
  playlist: PlaylistStub;
  state: Load<VideoStub[]>;
  refreshing: boolean;
  env: RowEnv;
  onBack: () => void;
  onRefresh: () => void;
  onDownloadAll: (videos: VideoStub[], playlist: PlaylistStub) => void;
  onDownload: (video: VideoStub, playlist: PlaylistStub) => void;
  onOpenStory: (storyKey: string) => void;
  onPlay: (video: VideoStub, playlist: PlaylistStub) => void;
  onDelete: (ep: Episode) => void;
}> = ({
  playlist,
  state,
  refreshing,
  env,
  onBack,
  onRefresh,
  onDownloadAll,
  onDownload,
  onOpenStory,
  onPlay,
  onDelete,
}) => {
  const items = useMemo(
    () => (state.kind === 'ok' ? groupStories(state.value) : []),
    [state],
  );

  return (
    <div className="flex flex-col h-full">
      <header
        className="sticky top-0 z-20 px-4 pt-3 pb-4 shrink-0"
        style={{ backgroundColor: 'var(--md-surface)' }}
      >
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                aria-label="Refresh playlist"
                className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--md-surface-container)',
                  color: 'var(--md-on-surface)',
                }}
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'm3-spin' : ''}`} />
              </button>
              {state.kind === 'ok' && state.value.length > 0 && (
                <DownloadAllButton onClick={() => onDownloadAll(state.value, playlist)} />
              )}
            </div>
          </div>
          <h1 className="font-display-expressive text-2xl sm:text-3xl mt-3 leading-tight line-clamp-2">
            {playlist.name}
          </h1>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-4 pb-6">
        <div className="max-w-4xl mx-auto">
          {state.kind === 'loading' && (
            <div className="flex items-center justify-center py-24">
              <ContainedLoader size={64} />
            </div>
          )}

          {state.kind === 'err' && <ErrorBox message={state.message} onRetry={onRefresh} />}

          {state.kind === 'ok' && (
            <div className="flex flex-col gap-[3px]">
              {items.map((item, i) =>
                item.kind === 'series' ? (
                  <SeriesRow
                    key={item.key}
                    series={item}
                    env={env}
                    index={i}
                    count={items.length}
                    onOpen={() => onOpenStory(item.key)}
                  />
                ) : (
                  <EpisodeRow
                    key={item.key}
                    video={item.video}
                    title={item.title}
                    tag={item.partTag}
                    playlist={playlist}
                    env={env}
                    index={i}
                    count={items.length}
                    onPlay={onPlay}
                    onDownload={onDownload}
                    onDelete={onDelete}
                  />
                ),
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export const StoryScreen: React.FC<{
  playlist: PlaylistStub;
  series: SeriesStory;
  refreshing: boolean;
  env: RowEnv;
  onBack: () => void;
  onRefresh: () => void;
  onDownloadAll: (videos: VideoStub[], playlist: PlaylistStub) => void;
  onDownload: (video: VideoStub, playlist: PlaylistStub) => void;
  onPlay: (video: VideoStub, playlist: PlaylistStub) => void;
  onDelete: (ep: Episode) => void;
}> = ({
  playlist,
  series,
  refreshing,
  env,
  onBack,
  onRefresh,
  onDownloadAll,
  onDownload,
  onPlay,
  onDelete,
}) => (
  <div className="flex flex-col h-full">
    <header
      className="sticky top-0 z-20 px-4 pt-3 pb-4 shrink-0"
      style={{ backgroundColor: 'var(--md-surface)' }}
    >
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="w-10 h-10 -ml-2 rounded-full flex items-center justify-center cursor-pointer hover:bg-black/5 dark:hover:bg-white/10"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label="Refresh story"
              className="w-10 h-10 rounded-full flex items-center justify-center cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: 'var(--md-surface-container)',
                color: 'var(--md-on-surface)',
              }}
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'm3-spin' : ''}`} />
            </button>
            <DownloadAllButton
              onClick={() =>
                onDownloadAll(
                  series.parts.map((p) => p.video),
                  playlist,
                )
              }
            />
          </div>
        </div>
        <h1 className="font-display-expressive text-2xl sm:text-3xl mt-3 leading-tight line-clamp-2">
          {series.title}
        </h1>
      </div>
    </header>

    <main className="flex-1 overflow-y-auto px-4 pb-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-[3px]">
        {series.parts.map((part, i) => (
          <EpisodeRow
            key={part.video.id}
            video={part.video}
            title={part.label}
            tag={null}
            playlist={playlist}
            env={env}
            index={i}
            count={series.parts.length}
            onPlay={onPlay}
            onDownload={onDownload}
            onDelete={onDelete}
          />
        ))}
      </div>
    </main>
  </div>
);
