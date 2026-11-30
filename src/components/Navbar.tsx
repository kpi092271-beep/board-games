import React, { useState } from 'react';
import { GameId } from '../types';
import { User } from '../services/authService';
import { audio } from '../services/audioService';
import {
  Volume2,
  VolumeX,
  Crown,
  CircleDot,
  Grid,
  Bomb,
  Gamepad2,
  Coins,
  LogOut,
  User as UserIcon,
} from 'lucide-react';

interface NavbarProps {
  currentGame: GameId;
  onSelectGame: (game: GameId) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
  onLogout: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentGame,
  onSelectGame,
  currentUser,
  onOpenAuth,
  onLogout,
}) => {
  const [isMuted, setIsMuted] = useState(audio.getMuted());

  const handleToggleMute = () => {
    const next = audio.toggleMute();
    setIsMuted(next);
  };

  const navItems: { id: GameId; label: string; icon: React.ReactNode; color: string }[] = [
    { id: 'lobby', label: '메인 로비', icon: <Gamepad2 className="w-4 h-4" />, color: 'hover:text-cyan-400' },
    { id: 'chess', label: '3D 체스', icon: <Crown className="w-4 h-4 text-cyan-400" />, color: 'hover:text-cyan-300' },
    { id: 'gomoku', label: '오목', icon: <CircleDot className="w-4 h-4 text-emerald-400" />, color: 'hover:text-emerald-300' },
    { id: 'baduk', label: '바둑', icon: <Grid className="w-4 h-4 text-purple-400" />, color: 'hover:text-purple-300' },
    { id: 'bomb', label: '폭탄 피하기', icon: <Bomb className="w-4 h-4 text-amber-400" />, color: 'hover:text-amber-300' },
  ];

  return (
    <header className="h-16 w-full bg-slate-950/90 border-b border-slate-800/80 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between z-40 sticky top-0">
      {/* Brand Logo */}
      <button
        onClick={() => {
          audio.playClick();
          onSelectGame('lobby');
        }}
        className="flex items-center gap-2 group cursor-pointer text-left shrink-0"
      >
        <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-purple-600 flex items-center justify-center shadow-lg shadow-cyan-500/20 group-hover:scale-105 transition-transform">
          <Gamepad2 className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="font-extrabold text-sm sm:text-base tracking-wider bg-gradient-to-r from-cyan-400 via-sky-300 to-purple-400 bg-clip-text text-transparent">
              OMNIGAME
            </span>
            <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-cyan-950 border border-cyan-500/40 text-cyan-400 hidden sm:inline">
              PORTAL
            </span>
          </div>
          <p className="text-[9px] text-slate-400 hidden lg:block">4종 미니게임 허브</p>
        </div>
      </button>

      {/* Navigation Tabs */}
      <nav className="flex items-center gap-1">
        {navItems.map(item => {
          const isActive = currentGame === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                audio.playClick();
                onSelectGame(item.id);
              }}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                isActive
                  ? 'bg-slate-800/90 text-cyan-300 border border-cyan-500/50 shadow-md shadow-cyan-950/40'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
              }`}
            >
              {item.icon}
              <span className={item.id !== 'lobby' && currentGame !== item.id ? 'hidden md:inline' : 'inline'}>
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Right Controls: User Profile / Gold & Actions */}
      <div className="flex items-center gap-2">
        {currentUser ? (
          <div className="flex items-center gap-2">
            {/* Nickname & Gold Badge */}
            <div className="flex items-center gap-2 bg-slate-900/90 border border-cyan-500/30 px-2.5 py-1 rounded-xl shadow-sm">
              <div className="flex items-center gap-1 text-slate-200 text-xs font-semibold">
                <UserIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span className="max-w-[70px] sm:max-w-[100px] truncate">{currentUser.nickname}</span>
              </div>
              <div className="h-3 w-[1px] bg-slate-700" />
              <div className="flex items-center gap-1 text-amber-400 text-xs font-bold" title="보유 골드">
                <Coins className="w-3.5 h-3.5" />
                <span>{currentUser.gold.toLocaleString()}G</span>
              </div>
            </div>

            {/* Logout button */}
            <button
              onClick={onLogout}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-slate-900 hover:bg-red-950/40 border border-slate-700 hover:border-red-500/50 text-slate-400 hover:text-red-400 text-xs font-medium transition-all flex items-center gap-1"
              title="로그아웃"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">로그아웃</span>
            </button>
          </div>
        ) : (
          <button
            onClick={onOpenAuth}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
          >
            <UserIcon className="w-3.5 h-3.5" />
            <span>로그인 / 회원가입</span>
          </button>
        )}

        {/* Download Standalone HTML */}
        <a
          href="/standalone.html"
          download="omnigame_portal.html"
          className="hidden xl:flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/60 text-slate-300 hover:text-cyan-300 text-xs font-semibold transition-all"
          title="단일 HTML 파일 다운로드"
        >
          <span>📥</span>
          <span>HTML 저장</span>
        </a>

        {/* Mute button */}
        <button
          onClick={handleToggleMute}
          className={`p-1.5 sm:p-2 rounded-xl border transition-colors ${
            isMuted
              ? 'bg-slate-900 border-red-500/40 text-red-400'
              : 'bg-slate-900 border-cyan-500/40 text-cyan-400 hover:bg-slate-800'
          }`}
          title={isMuted ? '음소거 해제' : '음소거'}
        >
          {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
      </div>
    </header>
  );
};

