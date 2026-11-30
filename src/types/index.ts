export type GameId = 'lobby' | 'chess' | 'gomoku' | 'baduk' | 'bomb';

export interface GameInfo {
  id: GameId;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  iconName: string;
  accentColor: string;
  bannerGradient: string;
  controlsSummary: string;
}
