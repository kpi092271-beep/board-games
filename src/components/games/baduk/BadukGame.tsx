import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  BadukBoard,
  calculateTerritory,
  findGroups,
  playBadukMove,
  calculateBadukAiMove,
} from './badukLogic';
import { audio } from '../../../services/audioService';
import { authService } from '../../../services/authService';
import confetti from 'canvas-confetti';
import { RotateCcw, Home, Info, Flag, Eye, SkipForward, AlertCircle, Bot, Users } from 'lucide-react';

interface BadukGameProps {
  onBackToLobby: () => void;
}

export const BadukGame: React.FC<BadukGameProps> = ({ onBackToLobby }) => {
  const [boardSize, setBoardSize] = useState<number>(15); // 15x15 default
  const [board, setBoard] = useState<BadukBoard>(() =>
    Array(15).fill(0).map(() => Array(15).fill(0))
  );
  const [currentTurn, setCurrentTurn] = useState<1 | 2>(1); // 1: Black, 2: White
  const [blackCaptures, setBlackCaptures] = useState(0); // White stones taken by Black
  const [whiteCaptures, setWhiteCaptures] = useState(0); // Black stones taken by White
  const [consecutivePasses, setConsecutivePasses] = useState(0);
  const [koPoint, setKoPoint] = useState<[number, number] | null>(null);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [winner, setWinner] = useState<'b' | 'w' | 'draw' | null>(null);
  const [winMessage, setWinMessage] = useState<string>('');
  const [showTerritory, setShowTerritory] = useState(false);
  const [hoverCoord, setHoverCoord] = useState<[number, number] | null>(null);
  const [illegalMessage, setIllegalMessage] = useState<string | null>(null);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);
  const [capturedRipples, setCapturedRipples] = useState<{ r: number; c: number; color: string; createdAt: number }[]>([]);
  const [showHelp, setShowHelp] = useState(false);

  // AI & Mode states
  const [isVsAi, setIsVsAi] = useState(true);
  const [isAiThinking, setIsAiThinking] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Reset
  const handleReset = useCallback((newSize = boardSize) => {
    setBoardSize(newSize);
    setBoard(Array(newSize).fill(0).map(() => Array(newSize).fill(0)));
    setCurrentTurn(1);
    setBlackCaptures(0);
    setWhiteCaptures(0);
    setConsecutivePasses(0);
    setKoPoint(null);
    setLastMove(null);
    setWinner(null);
    setWinMessage('');
    setShowTerritory(false);
    setIllegalMessage(null);
    setCaptureNotice(null);
    setCapturedRipples([]);
    setIsAiThinking(false);
  }, [boardSize]);

  // Pass turn
  const handlePass = useCallback(() => {
    if (winner) return;
    audio.playClick();
    const newPasses = consecutivePasses + 1;
    setConsecutivePasses(newPasses);

    if (newPasses >= 2) {
      // Game Ends -> Territory Count
      const score = calculateTerritory(board, boardSize);
      setShowTerritory(true);
      if (score.blackScore > score.whiteScore) {
        setWinner('b');
        authService.recordWin('baduk', 300);
        setWinMessage(`흑 ${score.blackScore}점 vs 백 ${score.whiteScore.toFixed(1)}점 (덤 6.5)으로 흑승!`);
        audio.playWinFanfare();
        confetti({ particleCount: 130, spread: 80, origin: { y: 0.6 } });
      } else {
        setWinner('w');
        setWinMessage(`백 ${score.whiteScore.toFixed(1)}점 vs 흑 ${score.blackScore}점으로 백승!`);
        audio.playWinFanfare();
        confetti({ particleCount: 130, spread: 80, origin: { y: 0.6 } });
      }
    } else {
      setCurrentTurn(prev => (prev === 1 ? 2 : 1));
    }
  }, [board, boardSize, consecutivePasses, winner]);

  // Place stone (Player or AI)
  const handlePlaceStone = (r: number, c: number) => {
    if (winner || board[r][c] !== 0) return;
    if (isVsAi && (currentTurn !== 1 || isAiThinking)) return;

    const result = playBadukMove(board, boardSize, r, c, currentTurn, koPoint);

    if (!result) {
      setIllegalMessage('착수 금지점입니다! (자충수 또는 패 규정)');
      setTimeout(() => setIllegalMessage(null), 2200);
      return;
    }

    const { newBoard, capturedCount, capturedStones, newKoPoint } = result;

    if (capturedCount > 0) {
      audio.playCapture();
      if (currentTurn === 1) {
        setBlackCaptures(prev => prev + capturedCount);
        setCaptureNotice(`💥 흑돌이 백돌 ${capturedCount}개를 포위 캡처하여 판에서 제거했습니다! (사석 +${capturedCount})`);
      } else {
        setWhiteCaptures(prev => prev + capturedCount);
        setCaptureNotice(`💥 백돌이 흑돌 ${capturedCount}개를 포위 캡처하여 판에서 제거했습니다! (사석 +${capturedCount})`);
      }
      setTimeout(() => setCaptureNotice(null), 3000);

      if (capturedStones && capturedStones.length > 0) {
        const newRipples = capturedStones.map(([cr, cc]) => ({
          r: cr,
          c: cc,
          color: currentTurn === 1 ? '#06b6d4' : '#f43f5e',
          createdAt: Date.now(),
        }));
        setCapturedRipples(prev => [...prev.slice(-20), ...newRipples]);
      }
    } else {
      audio.playStoneSound();
    }

    setBoard(newBoard);
    setLastMove([r, c]);
    setKoPoint(newKoPoint);
    setConsecutivePasses(0);
    setCurrentTurn(currentTurn === 1 ? 2 : 1);
  };

  // AI Turn (White = 2)
  useEffect(() => {
    if (isVsAi && currentTurn === 2 && !winner) {
      setIsAiThinking(true);
      const timer = setTimeout(() => {
        const aiMove = calculateBadukAiMove(board, boardSize, koPoint);

        if (!aiMove) {
          // AI passes
          handlePass();
          setIsAiThinking(false);
          return;
        }

        const [r, c] = aiMove;
        const result = playBadukMove(board, boardSize, r, c, 2, koPoint);

        if (result) {
          const { newBoard, capturedCount, capturedStones, newKoPoint } = result;
          if (capturedCount > 0) {
            audio.playCapture();
            setWhiteCaptures(prev => prev + capturedCount);
            setCaptureNotice(`💥 AI(백돌)가 흑돌 ${capturedCount}개를 포위 캡처하여 판에서 제거했습니다! (사석 +${capturedCount})`);
            setTimeout(() => setCaptureNotice(null), 3000);

            if (capturedStones && capturedStones.length > 0) {
              const newRipples = capturedStones.map(([cr, cc]) => ({
                r: cr,
                c: cc,
                color: '#f43f5e',
                createdAt: Date.now(),
              }));
              setCapturedRipples(prev => [...prev.slice(-20), ...newRipples]);
            }
          } else {
            audio.playStoneSound();
          }

          setBoard(newBoard);
          setLastMove([r, c]);
          setKoPoint(newKoPoint);
          setConsecutivePasses(0);
          setCurrentTurn(1);
        } else {
          handlePass();
        }
        setIsAiThinking(false);
      }, 450);

      return () => clearTimeout(timer);
    }
  }, [currentTurn, isVsAi, winner, board, boardSize, koPoint, handlePass]);

  // Resign
  const handleResign = () => {
    if (winner) return;
    const resigned = currentTurn;
    const vict = resigned === 1 ? 'w' : 'b';
    setWinner(vict);
    setWinMessage(resigned === 1 ? '흑돌이 기권하여 백돌 불계승!' : '백돌이 기권하여 흑돌 불계승!');
    audio.playGameOver();
  };

  // Canvas Render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const padding = 34;
    const cellSize = (width - padding * 2) / (boardSize - 1);

    // Background: Deep Cyber Go Board
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#131c2e');
    bgGrad.addColorStop(1, '#0a0e1a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Neon Border
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(padding - 6, padding - 6, (boardSize - 1) * cellSize + 12, (boardSize - 1) * cellSize + 12);

    // Grid Lines
    ctx.lineWidth = 1;
    for (let i = 0; i < boardSize; i++) {
      const pos = padding + i * cellSize;

      ctx.strokeStyle = i === 0 || i === boardSize - 1 ? '#0284c7' : '#334155';
      ctx.beginPath();
      ctx.moveTo(padding, pos);
      ctx.lineTo(width - padding, pos);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(pos, padding);
      ctx.lineTo(pos, height - padding);
      ctx.stroke();
    }

    // Star Points (Hoshi)
    const getStarPoints = (sz: number): [number, number][] => {
      if (sz === 15) {
        return [[3, 3], [3, 11], [7, 7], [11, 3], [11, 11]];
      } else if (sz === 19) {
        return [
          [3, 3], [3, 9], [3, 15],
          [9, 3], [9, 9], [9, 15],
          [15, 3], [15, 9], [15, 15],
        ];
      } else {
        return [[3, 3], [3, 9], [6, 6], [9, 3], [9, 9]];
      }
    };

    const stars = getStarPoints(boardSize);
    for (const [sr, sc] of stars) {
      const sx = padding + sc * cellSize;
      const sy = padding + sr * cellSize;
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Coordinates
    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < boardSize; i++) {
      const pos = padding + i * cellSize;
      const letter = String.fromCharCode(65 + (i >= 8 ? i + 1 : i));
      ctx.fillText(letter, pos, 18);
      ctx.fillText(String(boardSize - i), 18, pos);
    }

    // Territory Overlay (if enabled)
    if (showTerritory) {
      const terr = calculateTerritory(board, boardSize);
      for (let r = 0; r < boardSize; r++) {
        for (let c = 0; c < boardSize; c++) {
          const t = terr.territoryMap[r][c];
          if (t !== 0) {
            const tx = padding + c * cellSize;
            const ty = padding + r * cellSize;
            ctx.fillStyle = t === 1 ? 'rgba(56, 189, 248, 0.4)' : 'rgba(244, 63, 94, 0.4)';
            ctx.fillRect(tx - cellSize * 0.25, ty - cellSize * 0.25, cellSize * 0.5, cellSize * 0.5);
          }
        }
      }
    }

    // Stones & Atari Alerts
    const stoneRadius = cellSize * 0.44;
    const groups = findGroups(board, boardSize);

    // Mark groups in Atari (1 liberty remaining)
    const atariStones = new Set<string>();
    groups.forEach(g => {
      if (g.liberties.size === 1) {
        g.stones.forEach(([ar, ac]) => atariStones.add(`${ar},${ac}`));
      }
    });

    for (let r = 0; r < boardSize; r++) {
      for (let c = 0; c < boardSize; c++) {
        const val = board[r][c];
        if (val === 0) continue;

        const cx = padding + c * cellSize;
        const cy = padding + r * cellSize;

        // Shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;

        // Radial gradient for 3D stone
        const grad = ctx.createRadialGradient(
          cx - stoneRadius * 0.3,
          cy - stoneRadius * 0.35,
          stoneRadius * 0.1,
          cx,
          cy,
          stoneRadius
        );

        if (val === 1) {
          // Black Stone
          grad.addColorStop(0, '#475569');
          grad.addColorStop(0.4, '#1e293b');
          grad.addColorStop(1, '#090d16');
        } else {
          // White Stone
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.5, '#e2e8f0');
          grad.addColorStop(1, '#94a3b8');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, stoneRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Atari Warning Ring (단수 알림)
        if (atariStones.has(`${r},${c}`)) {
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, stoneRadius * 0.55, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Last Move Indicator
    if (lastMove) {
      const [lr, lc] = lastMove;
      const lx = padding + lc * cellSize;
      const ly = padding + lr * cellSize;
      const stoneColor = board[lr][lc];

      ctx.fillStyle = stoneColor === 1 ? '#06b6d4' : '#ef4444';
      ctx.beginPath();
      ctx.arc(lx, ly, stoneRadius * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ko Point Indicator
    if (koPoint) {
      const [kr, kc] = koPoint;
      const kx = padding + kc * cellSize;
      const ky = padding + kr * cellSize;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.strokeRect(kx - cellSize * 0.25, ky - cellSize * 0.25, cellSize * 0.5, cellSize * 0.5);
    }

    // Hover Preview
    if (hoverCoord && !winner && (!isVsAi || (currentTurn === 1 && !isAiThinking))) {
      const [hr, hc] = hoverCoord;
      if (board[hr][hc] === 0) {
        const hx = padding + hc * cellSize;
        const hy = padding + hr * cellSize;

        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.fillStyle = currentTurn === 1 ? '#0f172a' : '#f8fafc';
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(hx, hy, stoneRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Captured Stone Vanish & Disintegration Ripples
    const now = Date.now();
    for (const rip of capturedRipples) {
      const elapsed = now - rip.createdAt;
      if (elapsed < 2000) {
        const progress = elapsed / 2000;
        const rx = padding + rip.c * cellSize;
        const ry = padding + rip.r * cellSize;

        ctx.save();
        ctx.strokeStyle = rip.color;
        ctx.lineWidth = Math.max(1, 2.5 * (1 - progress));
        ctx.globalAlpha = Math.max(0, 1 - progress);

        // Expanding shockwave ring
        ctx.beginPath();
        ctx.arc(rx, ry, stoneRadius * (0.6 + progress * 0.9), 0, Math.PI * 2);
        ctx.stroke();

        // Vanish 'X' mark
        const arm = stoneRadius * 0.35 * (1 - progress * 0.4);
        ctx.beginPath();
        ctx.moveTo(rx - arm, ry - arm);
        ctx.lineTo(rx + arm, ry + arm);
        ctx.moveTo(rx + arm, ry - arm);
        ctx.lineTo(rx - arm, ry + arm);
        ctx.stroke();

        ctx.restore();
      }
    }
  }, [board, boardSize, currentTurn, lastMove, koPoint, winner, showTerritory, hoverCoord, isVsAi, isAiThinking, capturedRipples]);

  // Click & Hover Handler
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const padding = 34;
    const cellSize = (canvas.width - padding * 2) / (boardSize - 1);

    const c = Math.round((x - padding) / cellSize);
    const r = Math.round((y - padding) / cellSize);

    if (r >= 0 && r < boardSize && c >= 0 && c < boardSize) {
      handlePlaceStone(r, c);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const padding = 34;
    const cellSize = (canvas.width - padding * 2) / (boardSize - 1);

    const c = Math.round((x - padding) / cellSize);
    const r = Math.round((y - padding) / cellSize);

    if (r >= 0 && r < boardSize && c >= 0 && c < boardSize) {
      setHoverCoord([r, c]);
    } else {
      setHoverCoord(null);
    }
  };

  return (
    <div className="relative w-full min-h-[calc(100vh-64px)] flex flex-col items-center justify-center p-4 bg-slate-950 text-slate-100 select-none">
      {/* Top Header Bar */}
      <div className="w-full max-w-xl flex items-center justify-between mb-3">
        {/* Status indicator */}
        <div className="flex items-center gap-3 bg-slate-900/90 border border-cyan-500/30 px-4 py-2 rounded-xl shadow-md">
          <div className="flex items-center gap-2">
            <span
              className={`w-3.5 h-3.5 rounded-full border border-slate-700 ${
                currentTurn === 1 ? 'bg-black shadow-inner shadow-cyan-500/50' : 'bg-white shadow-md'
              }`}
            />
            <span className="text-sm font-semibold">
              {winner
                ? winMessage
                : isAiThinking
                ? 'AI 생각 중... (백)'
                : currentTurn === 1
                ? '당신의 턴 (흑돌)'
                : isVsAi
                ? 'AI 턴 (백돌)'
                : '백돌 턴'}
            </span>
          </div>

          {/* Captured Counts */}
          <div className="text-xs text-slate-400 border-l border-slate-700 pl-3 flex items-center gap-2">
            <span>
              흑 사석: <strong className="text-cyan-400">{blackCaptures}</strong>
            </span>
            <span>
              백 사석: <strong className="text-pink-400">{whiteCaptures}</strong>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* AI vs 2-Player Toggle */}
          <button
            onClick={() => {
              setIsVsAi(!isVsAi);
              handleReset(boardSize);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-300 hover:text-cyan-400 transition-colors"
            title="대전 모드 전환"
          >
            {isVsAi ? <Bot className="w-3.5 h-3.5 text-cyan-400" /> : <Users className="w-3.5 h-3.5 text-purple-400" />}
            {isVsAi ? 'vs AI' : '로컬 2인'}
          </button>

          {/* Board Size Selector */}
          <select
            value={boardSize}
            onChange={e => handleReset(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 text-slate-300 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-cyan-500"
          >
            <option value={15}>15x15 (기본)</option>
            <option value={13}>13x13 (간이)</option>
            <option value={19}>19x19 (정규)</option>
          </select>

          <button
            onClick={handlePass}
            disabled={!!winner || isAiThinking}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-purple-500/40 hover:bg-purple-500/20 text-purple-300 text-xs font-medium transition-all disabled:opacity-40"
            title="착수 포기 / 패스"
          >
            <SkipForward className="w-3.5 h-3.5" />
            패스 {consecutivePasses === 1 && '(1)'}
          </button>

          <button
            onClick={handleResign}
            disabled={!!winner || isAiThinking}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-900 border border-red-500/40 hover:bg-red-500/20 text-red-300 text-xs font-medium transition-all disabled:opacity-40"
            title="기권"
          >
            <Flag className="w-3.5 h-3.5" />
            기권
          </button>

          <button
            onClick={() => handleReset(boardSize)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-amber-500/40 hover:bg-amber-500/20 text-amber-300 text-xs font-medium transition-all"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            리셋
          </button>

          <button
            onClick={onBackToLobby}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 border border-cyan-500/40 hover:bg-cyan-500/20 text-cyan-300 text-xs font-medium transition-all"
          >
            <Home className="w-3.5 h-3.5" />
            메인
          </button>
        </div>
      </div>

      {/* Illegal Move Toast Alert */}
      {illegalMessage && (
        <div className="absolute top-16 z-30 bg-red-950/90 border border-red-500/60 text-red-200 px-4 py-1.5 rounded-xl text-xs font-medium flex items-center gap-2 shadow-lg backdrop-blur-sm animate-bounce">
          <AlertCircle className="w-4 h-4 text-red-400" />
          {illegalMessage}
        </div>
      )}

      {/* Capture Notice Toast Alert */}
      {captureNotice && (
        <div className="absolute top-16 z-30 bg-emerald-950/90 border border-emerald-500/60 text-emerald-200 px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-2xl backdrop-blur-md animate-pulse">
          <span className="text-base">💥</span>
          {captureNotice}
        </div>
      )}

      {/* Go Rule Clarification Banner */}
      <div className="w-full max-w-xl bg-slate-900/80 border border-cyan-500/30 rounded-xl px-3.5 py-1.5 mb-2 text-[11px] text-slate-300 flex items-center justify-between shadow-sm">
        <span className="flex items-center gap-1.5">
          <span className="text-cyan-400 font-bold">💡 정통 바둑 규칙:</span>
          <span>상대 돌의 상·하·좌·우 활로(숨구멍)가 0이 되면 완전히 제거되어 사석이 됩니다. <em className="text-amber-400 not-italic font-medium">(오셀로처럼 돌이 뒤집히지 않음)</em></span>
        </span>
      </div>

      {/* Main Board Canvas */}
      <div className="relative rounded-2xl p-1 bg-gradient-to-br from-cyan-500/30 via-slate-800/80 to-purple-500/30 shadow-2xl shadow-cyan-950/40">
        <canvas
          ref={canvasRef}
          width={580}
          height={580}
          onClick={handleCanvasClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverCoord(null)}
          className="rounded-xl cursor-pointer max-w-[92vw] max-h-[70vh] aspect-square object-contain"
        />
      </div>

      {/* Footer Info & Territory estimation toggle */}
      <div className="mt-3 flex items-center justify-between w-full max-w-xl text-xs text-slate-400 px-2">
        <div className="flex items-center gap-3">
          <span>💡 상대 돌의 모든 활로(숨구멍)를 막으면 따먹을 수 있습니다.</span>
          <button
            onClick={() => setShowTerritory(!showTerritory)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs transition-colors ${
              showTerritory
                ? 'bg-cyan-500/20 border-cyan-500 text-cyan-300'
                : 'bg-slate-900 border-slate-700 hover:border-slate-500 text-slate-300'
            }`}
          >
            <Eye className="w-3 h-3" />
            형세 판단 {showTerritory ? 'ON' : 'OFF'}
          </button>
        </div>

        <button
          onClick={() => setShowHelp(true)}
          className="flex items-center gap-1 hover:text-cyan-400 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          바둑 규칙
        </button>
      </div>

      {/* Help Modal */}
      {showHelp && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
              <Info className="w-5 h-5" /> 바둑(Baduk / Go) 기본 규칙
            </h3>
            <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              <p>
                • <strong>플레이어(흑) vs AI(백)</strong>: 당신이 흑돌을 두면 지능형 바둑 AI가 단수/포위 기회 및 활로 확보 위치를 계산하여 백돌을 응수합니다.
              </p>
              <p>
                • <strong>돌 따먹기(사석 포위)</strong>: 연결된 돌들의 상하좌우 모든 빈 교차점(활로, Liberties)을 둘러싸면 상대 돌을 따먹습니다.
              </p>
              <p>
                • <strong>단수(Atari) 경고</strong>: 활로가 1개만 남은 위기의 돌에는 황색 링 마커가 표시됩니다.
              </p>
              <p>
                • <strong>착수 금지점(자충수)</strong>: 돌을 놓았을 때 자신의 활로가 전혀 없는 자리는 둘 수 없습니다. (단, 상대 돌을 따먹어 활로가 생기는 경우는 착수 가능)
              </p>
              <p>
                • <strong>패(Ko) 규칙</strong>: 한 돌을 따먹은 직후, 상대방이 즉시 다시 되따먹는 무한 루프를 방지하기 위해 1턴 쉬어야 합니다.
              </p>
              <p>
                • <strong>종국 및 계가</strong>: 양 플레이어가 연속으로 [패스]를 누르면 대국이 종료되고 영토 계산(덤 6.5점 포함)으로 승패가 판정됩니다.
              </p>
            </div>
            <button
              onClick={() => setShowHelp(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:from-cyan-400 hover:to-blue-500 transition-all"
            >
              닫기
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
