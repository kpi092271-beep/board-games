import React from 'react';
import { GameId } from '../types';
import { audio } from '../services/audioService';
import { User } from '../services/authService';
import {
  Crown,
  CircleDot,
  Grid,
  Bomb,
  Play,
  Sparkles,
  Shield,
  Layers,
  ArrowRight,
  Coins,
  Trophy,
  User as UserIcon,
  Database,
} from 'lucide-react';

interface LobbyProps {
  onSelectGame: (game: GameId) => void;
  currentUser: User | null;
  onOpenAuth: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({ onSelectGame, currentUser, onOpenAuth }) => {
  const games = [
    {
      id: 'chess' as GameId,
      title: '3D 체스',
      englishTitle: 'Chess 3D',
      badge: 'Three.js 3D & AI 1v1',
      icon: <Crown className="w-8 h-8 text-cyan-400" />,
      accentBorder: 'hover:border-cyan-400/80',
      glowColor: 'group-hover:shadow-cyan-500/20',
      gradient: 'from-cyan-500/20 via-blue-500/10 to-transparent',
      tagColor: 'bg-cyan-950 text-cyan-400 border-cyan-500/30',
      description:
        'Three.js 입체 그래픽 기반의 3D 보드와 체스 기물. 마우스 드래그로 시점을 회전하며 백(플레이어) vs 흑(AI)의 치열한 1v1 턴제 체스를 즐기세요.',
      features: ['입체감 있는 3D 보드판 및 기물', '마우스 드래그 360° 자유 시점 조절', '플레이어(백) vs AI(흑) 1v1 대전', '이동 유효 경로 하이라이트 및 체크 감지'],
    },
    {
      id: 'gomoku' as GameId,
      title: '오목',
      englishTitle: 'Gomoku',
      badge: '15×15 Classic Board',
      icon: <CircleDot className="w-8 h-8 text-emerald-400" />,
      accentBorder: 'hover:border-emerald-400/80',
      glowColor: 'group-hover:shadow-emerald-500/20',
      gradient: 'from-emerald-500/20 via-teal-500/10 to-transparent',
      tagColor: 'bg-emerald-950 text-emerald-400 border-emerald-500/30',
      description:
        '15×15 격자판에서 펼쳐지는 정통 턴제 오목 게임. 가로, 세로, 대각선으로 5개의 돌을 먼저 완성하여 승리하세요.',
      features: ['15×15 정규 오목 규격 판', '가로/세로/대각선 5목 판정 & 연결선 연출', '스마트 오목 AI 대전 및 로컬 2인 모드', '착수 가이드 프리뷰 & 무르기(Undo) 기능'],
    },
    {
      id: 'baduk' as GameId,
      title: '바둑',
      englishTitle: 'Baduk / Go',
      badge: '플레이어(흑) vs AI(백) 대국',
      icon: <Grid className="w-8 h-8 text-purple-400" />,
      accentBorder: 'hover:border-purple-400/80',
      glowColor: 'group-hover:shadow-purple-500/20',
      gradient: 'from-purple-500/20 via-indigo-500/10 to-transparent',
      tagColor: 'bg-purple-950 text-purple-400 border-purple-500/30',
      description:
        '플레이어(흑) vs 지능형 AI(백) 1v1 대전. 활로가 0이 된 상대 돌을 자동으로 들어내며, 단수/포위 기회 및 활로 확보 위치를 계산하여 응수합니다.',
      features: ['15×15 (13×13, 19×19 선택 가능)', 'AI 단수·포위·활로 연산 자동 착수', '활로(Liberties) 계산 & 사석 자동 캡처', '착수금지(자충수)/패(Ko) 룰 & 형세 판단'],
    },
    {
      id: 'bomb' as GameId,
      title: '폭탄 피하기',
      englishTitle: 'Bomb Dodge',
      badge: '1~20 Stage & WASD Controls',
      icon: <Bomb className="w-8 h-8 text-amber-400" />,
      accentBorder: 'hover:border-amber-400/80',
      glowColor: 'group-hover:shadow-amber-500/20',
      gradient: 'from-amber-500/20 via-orange-500/10 to-transparent',
      tagColor: 'bg-amber-950 text-amber-400 border-amber-500/30',
      description:
        '오직 [W, A, S, D] 키만을 사용하여 쏟아지는 폭탄을 회피하는 아케이드 게임! 1단계부터 20단계까지 버텨내고 쉴드 아이템을 활용하세요.',
      features: ['오직 [W, A, S, D] 키 전용 조작 체계', '1단계~20단계 점진적 난이도 서바이벌', '기본 3개 목숨(HP) 시스템', '쉴드(🛡️) 아이템 & [중복 무효화 룰] 완벽 적용'],
    },
  ];

  const handleLaunch = (id: GameId) => {
    audio.playClick();
    onSelectGame(id);
  };

  return (
    <div className="w-full min-h-[calc(100vh-64px)] bg-slate-950 text-slate-100 flex flex-col items-center py-6 px-4 sm:px-6 lg:px-12">
      {/* Hero Section */}
      <div className="max-w-4xl text-center mb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-slate-900 border border-cyan-500/30 text-cyan-300 text-xs font-semibold mb-3 shadow-inner">
          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
          네온 테마 종합 미니게임 포털
        </div>

        <h1 className="text-3xl sm:text-5xl font-black tracking-tight mb-3">
          <span className="bg-gradient-to-r from-cyan-400 via-sky-200 to-purple-400 bg-clip-text text-transparent">
            4 CLASSIC &amp; ACTION GAMES
          </span>
        </h1>

        <p className="text-xs sm:text-sm text-slate-400 max-w-2xl mx-auto leading-relaxed">
          외부 게임 엔진 없이 순수 웹 기술과 Three.js로 구현된 고품격 미니게임 4종 모음입니다.
          원하는 게임을 선택하여 즉시 플레이해 보세요.
        </p>
      </div>

      {/* User Status & localStorage Info Banner */}
      <div className="w-full max-w-5xl mb-8">
        {currentUser ? (
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-cyan-950/30 border border-cyan-500/30 p-4 sm:p-5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-cyan-500 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-cyan-500/20 shrink-0">
                <UserIcon className="w-6 h-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-bold text-white">
                    <strong className="text-cyan-400">{currentUser.nickname}</strong> 님, 환영합니다!
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                    ID: {currentUser.id}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-xs text-slate-300">
                  <span className="flex items-center gap-1 text-amber-400 font-bold">
                    <Coins className="w-3.5 h-3.5" />
                    보유 골드: {currentUser.gold.toLocaleString()} G
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="flex items-center gap-1 text-sky-400 font-medium">
                    <Bomb className="w-3.5 h-3.5" />
                    최고 폭탄 피하기: {currentUser.bestBombStage}단계
                  </span>
                  <span className="text-slate-600">|</span>
                  <span className="flex items-center gap-1 text-purple-400 font-medium">
                    <Trophy className="w-3.5 h-3.5" />
                    전적: 체스 {currentUser.wins?.chess || 0}승 • 오목 {currentUser.wins?.gomoku || 0}승 • 바둑 {currentUser.wins?.baduk || 0}승
                  </span>
                </div>
              </div>
            </div>

            {/* Dev Inspect Hint Badge */}
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-400">
              <Database className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span>F12 개발자 도구 → Local Storage → <code className="text-cyan-400 font-mono">users</code> 실시간 동기화</span>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-purple-950/30 border border-purple-500/30 p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-purple-950 border border-purple-500/40 flex items-center justify-center text-purple-300 shrink-0">
                <Coins className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-200">
                  로그인하고 게임 승리 시 🪙 골드 보상 및 전적을 저장하세요!
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  신규 회원가입 즉시 1,000G 보너스 지급 (localStorage 기반 안전 저장)
                </p>
              </div>
            </div>
            <button
              onClick={onOpenAuth}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-lg shadow-cyan-950/40 transition-all cursor-pointer whitespace-nowrap"
            >
              로그인 / 회원가입
            </button>
          </div>
        )}
      </div>

      {/* 4 Games Grid Showcase */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full max-w-5xl mb-12">
        {games.map(game => (
          <div
            key={game.id}
            onClick={() => handleLaunch(game.id)}
            className={`group relative rounded-2xl bg-slate-900/80 border border-slate-800 ${game.accentBorder} p-6 flex flex-col justify-between transition-all duration-300 hover:-translate-y-1 hover:shadow-2xl ${game.glowColor} cursor-pointer backdrop-blur-sm`}
          >
            {/* Top gradient accent */}
            <div
              className={`absolute inset-0 rounded-2xl bg-gradient-to-br ${game.gradient} pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity`}
            />

            <div className="relative z-10">
              {/* Header inside card */}
              <div className="flex items-start justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-700/60 shadow-md group-hover:scale-110 transition-transform">
                    {game.icon}
                  </div>
                  <div>
                    <h3 className="text-xl font-bold text-slate-100 group-hover:text-cyan-300 transition-colors">
                      {game.title}
                    </h3>
                    <span className="text-xs text-slate-400 font-mono">{game.englishTitle}</span>
                  </div>
                </div>

                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border ${game.tagColor}`}
                >
                  {game.badge}
                </span>
              </div>

              {/* Description */}
              <p className="text-xs sm:text-sm text-slate-300 mb-4 leading-relaxed line-clamp-3">
                {game.description}
              </p>

              {/* Feature Bullets */}
              <ul className="space-y-1.5 mb-6 text-xs text-slate-400">
                {game.features.map((feat, idx) => (
                  <li key={idx} className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Launch Button */}
            <div className="relative z-10 pt-3 border-t border-slate-800/80 flex items-center justify-between">
              <span className="text-xs text-slate-500 font-mono">1 Click Instant Play</span>
              <button
                onClick={e => {
                  e.stopPropagation();
                  handleLaunch(game.id);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-bold shadow-lg shadow-cyan-950/50 transition-all group-hover:gap-2.5"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                게임 시작
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Footer Specs Note */}
      <div className="w-full max-w-5xl py-4 border-t border-slate-800/80 text-center text-xs text-slate-500 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-cyan-500" />
          <span>HTML5 Canvas • Three.js (WebGL PBR) • Web Audio API Synthesizer</span>
        </div>
        
        <div className="flex items-center gap-4">
          <a
            href="/standalone.html"
            download="omnigame_portal.html"
            className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-900 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/15 transition-all text-xs font-semibold"
          >
            <span>📥</span> 단일 .html 파일 다운로드
          </a>
          <div className="flex items-center gap-1 text-slate-500">
            <Shield className="w-4 h-4 text-amber-500" />
            <span>오프라인 단일 파일 동작 지원</span>
          </div>
        </div>
      </div>
    </div>
  );
};
