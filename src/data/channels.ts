/** The two channels the app browses; each gets its own tab. */
export enum ChannelId {
  SHORT = 'short',
  LONG = 'long',
}

export interface ChannelInfo {
  id: ChannelId;
  url: string;
  title: string;
  tabLabel: string;
}

export const CHANNELS: ChannelInfo[] = [
  {
    id: ChannelId.SHORT,
    url: 'https://www.youtube.com/@kollol2.0',
    title: 'Golpokothon by Kollol 2.0',
    tabLabel: 'Short',
  },
  {
    id: ChannelId.LONG,
    url: 'https://www.youtube.com/@kollol',
    title: 'Golpokothon by Kollol',
    tabLabel: 'Long',
  },
];

export function channelById(id: ChannelId): ChannelInfo {
  return CHANNELS.find((c) => c.id === id) || CHANNELS[0];
}
