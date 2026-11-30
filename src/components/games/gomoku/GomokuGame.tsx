import React, { useRef, useEffect, useState, useCallback } from 'react';
import {
  BOARD_SIZE,
  GomokuBoard,
  WinResult,
  calculateGomokuAiMove,
  checkWin,
  createEmptyBoard,
  isBoardFull,
} from './gomokuLogic';
import { audio } from '../../../services/audioService';
import { authService } from '../../../services/authService';
import confetti from 'canvas-confetti';
import { RotateCcw, Home, Info, Undo2, Users, Bot } from 'lucide-react';

interface GomokuGameProps {
  onBackToLobby: () => void;
}

export const GomokuGame: React.FC<GomokuGameProps> = ({ onBackToLobby }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [board, setBoard] = useState<GomokuBoard>(createEmptyBoard);
  const [currentTurn, setCurrentTurn] = useState<1 | 2>(1); // 1: Black, 2: White
  const [history, setHistory] = useState<{ board: GomokuBoard; turn: 1 | 2; lastMove: [number, number] | null }[]>([]);
  const [lastMove, setLastMove] = useState<[number, number] | null>(null);
  const [winResult, setWinResult] = useState<WinResult | null>(null);
  const [isDraw, setIsDraw] = useState(false);
  const [isVsAi, setIsVsAi] = useState(true);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [hoverCoord, setHoverCoord] = useState<[number, number] | null>(null);
  const [showHelp, setShowHelp] = useState(false);

  // Restart
  const handleReset = useCallback(() => {
    setBoard(createEmptyBoard());
    setCurrentTurn(1);
    setHistory([]);
    setLastMove(null);
    setWinResult(null);
    setIsDraw(false);
    setIsAiThinking(false);
    setHoverCoord(null);
  }, []);

  // Make move
  const placeStone = useCallback(
    (r: number, c: number) => {
      if (board[r][c] !== 0 || winResult || isDraw || isAiThinking) return;

      const player = currentTurn;
      const nextBoard = board.map(row => [...row]);
      nextBoard[r][c] = player;

      // Save history for undo
      setHistory(prev => [...prev, { board, turn: currentTurn, lastMove }]);
      setBoard(nextBoard);
      setLastMove([r, c]);
      audio.playStoneSound();

      // Check win
      const result = checkWin(nextBoard, r, c);
      if (result) {
        setWinResult(result);
        if (player === 1) {
          authService.recordWin('gomoku', 300);
        }
        audio.playWinFanfare();
        confetti({ particleCount: 130, spread: 80, origin: { y: 0.6 } });
        return;
      }

      if (isBoardFull(nextBoard)) {
        setIsDraw(true);
        return;
      }

      // Switch turn
      const nextTurn = player === 1 ? 2 : 1;
      setCurrentTurn(nextTurn);
    },
    [board, currentTurn, winResult, isDraw, isAiThinking, lastMove]
  );

  // AI Turn (Player is Black 1, AI is White 2)
  useEffect(() => {
    if (isVsAi && currentTurn === 2 && !winResult && !isDraw) {
      setIsAiThinking(true);
      const timer = setTimeout(() => {
        const aiMove = calculateGomokuAiMove(board, 2);
        if (aiMove) {
          const [r, c] = aiMove;
          const nextBoard = board.map(row => [...row]);
          nextBoard[r][c] = 2;

          setHistory(prev => [...prev, { board, turn: 2, lastMove }]);
          setBoard(nextBoard);
          setLastMove([r, c]);
          audio.playStoneSound();

          const result = checkWin(nextBoard, r, c);
          if (result) {
            setWinResult(result);
            audio.playGameOver();
          } else if (isBoardFull(nextBoard)) {
            setIsDraw(true);
          } else {
            setCurrentTurn(1);
          }
        }
        setIsAiThinking(false);
      }, 450);

      return () => clearTimeout(timer);
    }
  }, [currentTurn, isVsAi, board, winResult, isDraw, lastMove]);

  // Undo move
  const handleUndo = () => {
    if (history.length === 0 || winResult || isAiThinking) return;

    if (isVsAi && history.length >= 2) {
      // Undo both AI move and Player move
      const targetState = history[history.length - 2];
      setBoard(targetState.board);
      setCurrentTurn(targetState.turn);
      setLastMove(targetState.lastMove);
      setHistory(prev => prev.slice(0, -2));
    } else {
      const lastState = history[history.length - 1];
      setBoard(lastState.board);
      setCurrentTurn(lastState.turn);
      setLastMove(lastState.lastMove);
      setHistory(prev => prev.slice(0, -1));
    }
    audio.playClick();
  };

  // Render Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const padding = 34;
    const cellSize = (width - padding * 2) / (BOARD_SIZE - 1);

    // 1. Board Background (Deep cyber walnut / obsidian gradient)
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#151c2c');
    bgGrad.addColorStop(1, '#0b0f19');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle neon border
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 2;
    ctx.strokeRect(6, 6, width - 12, height - 12);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.strokeRect(padding - 6, padding - 6, (BOARD_SIZE - 1) * cellSize + 12, (BOARD_SIZE - 1) * cellSize + 12);

    // 2. Grid lines
    ctx.lineWidth = 1;
    for (let i = 0; i < BOARD_SIZE; i++) {
      const pos = padding + i * cellSize;

      // Horizontal line
      ctx.strokeStyle = i === 0 || i === BOARD_SIZE - 1 ? '#0284c7' : '#334155';
      ctx.beginPath();
      ctx.moveTo(padding, pos);
      ctx.lineTo(width - padding, pos);
      ctx.stroke();

      // Vertical line
      ctx.beginPath();
      ctx.moveTo(pos, padding);
      ctx.lineTo(pos, height - padding);
      ctx.stroke();
    }

    // 3. Star points (Hoshi) on 15x15: (3,3), (3,11), (7,7), (11,3), (11,11)
    const starPoints = [
      [3, 3], [3, 11], [7, 7], [11, 3], [11, 11]
    ];
    for (const [sr, sc] of starPoints) {
      const sx = padding + sc * cellSize;
      const sy = padding + sr * cellSize;
      ctx.fillStyle = '#06b6d4';
      ctx.beginPath();
      ctx.arc(sx, sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Draw coordinate labels (1..15 and A..O)
    ctx.fillStyle = '#64748b';
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < BOARD_SIZE; i++) {
      const pos = padding + i * cellSize;
      const letter = String.fromCharCode(65 + (i >= 8 ? i + 1 : i)); // Skip 'I' traditionally or standard A-O
      ctx.fillText(letter, pos, 18);
      ctx.fillText(String(15 - i), 18, pos);
    }

    // 5. Draw Stones
    const stoneRadius = cellSize * 0.44;

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const val = board[r][c];
        if (val === 0) continue;

        const cx = padding + c * cellSize;
        const cy = padding + r * cellSize;

        // Shadow
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 6;
        ctx.shadowOffsetX = 3;
        ctx.shadowOffsetY = 3;

        // Radial gradient for 3D stone appearance
        const grad = ctx.createRadialGradient(
          cx - stoneRadius * 0.3,
          cy - stoneRadius * 0.35,
          stoneRadius * 0.1,
          cx,
          cy,
          stoneRadius
        );

        if (val === 1) {
          // Black Stone: Deep charcoal to rich obsidian with blue specular
          grad.addColorStop(0, '#475569');
          grad.addColorStop(0.4, '#1e293b');
          grad.addColorStop(1, '#090d16');
        } else {
          // White Stone: Crisp pearl ivory with cyan tint
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.5, '#e2e8f0');
          grad.addColorStop(1, '#94a3b8');
        }

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, stoneRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Highlight ring on winning stones
        if (winResult && winResult.winningLine.some(([wr, wc]) => wr === r && wc === c)) {
          ctx.strokeStyle = '#10b981';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(cx, cy, stoneRadius + 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // 6. Last Move Indicator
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

    // 7. Hover Preview (Ghost stone)
    if (hoverCoord && !winResult && !isDraw && !isAiThinking) {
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

    // 8. Winning Connect Line
    if (winResult) {
      const pts = winResult.winningLine;
      if (pts.length >= 2) {
        const start = pts[0];
        const end = pts[pts.length - 1];
        const sx = padding + start[1] * cellSize;
        const sy = padding + start[0] * cellSize;
        const ex = padding + end[1] * cellSize;
        const ey = padding + end[0] * cellSize;

        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.shadowColor = '#10b981';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.restore();
      }
    }
  }, [board, currentTurn, lastMove, winResult, isDraw, hoverCoord, isAiThinking]);

  // Canvas Mouse Click & Hover
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    const padding = 34;
    const cellSize = (canvas.width - padding * 2) / (BOARD_SIZE - 1);

    const c = Math.round((x - padding) / cellSize);
    const r = Math.round((y - padding) / cellSize);

    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
      placeStone(r, c);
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
    const cellSize = (canvas.width - padding * 2) / (BOARD_SIZE - 1);

    const c = Math.round((x - padding) / cellSize);
    const r = Math.round((y - padding) / cellSize);

    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE) {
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
              {winResult
                ? winResult.winner === 1
                  ? '🏆 흑돌(Black) 승리!'
                  : '🏆 백돌(White) 승리!'
                : isDraw
                ? '🤝 무승부!'
                : isAiThinking
                ? 'AI 생각 중...'
                : currentTurn === 1
                ? '흑돌 턴 (선공)'
                : isVsAi
                ? 'AI 백돌 턴'
                : '백돌 턴'}
            </span>
          </div>

          <div className="text-xs text-slate-400 border-l border-slate-700 pl-3">
            {history.length}수
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2">
          {/* AI vs 2-Player Toggle */}
          <button
            onClick={() => {
              setIsVsAi(!isVsAi);
              handleReset();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-xs font-medium text-slate-300 hover:text-cyan-400 transition-colors"
            title="대전 모드 전환"
          >
            {isVsAi ? <Bot className="w-3.5 h-3.5 text-cyan-400" /> : <Users className="w-3.5 h-3.5 text-purple-400" />}
            {isVsAi ? 'vs AI' : '로컬 2인'}
          </button>

          <button
            onClick={handleUndo}
            disabled={history.length === 0 || !!winResult || isAiThinking}
            className="p-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-slate-300 disabled:opacity-40 disabled:pointer-events-none hover:text-cyan-400 transition-colors"
            title="무르기"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            onClick={handleReset}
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

      {/* Footer Info */}
      <div className="mt-3 flex items-center justify-between w-full max-w-xl text-xs text-slate-400 px-2">
        <span>💡 15x15 오목 • 5목을 먼저 완성하면 승리</span>
        <button
          onClick={() => setShowHelp(true)}
          className="flex items-center gap-1 hover:text-cyan-400 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          규칙 안내
        </button>
      </div>

      {/* Help Modal */}
      {showHelp && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
              <Info className="w-5 h-5" /> 오목 규칙 안내
            </h3>
            <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              <p>
                • <strong>판 크기</strong>: 15×15 표준 오목 격자판입니다.
              </p>
              <p>
                • <strong>진행 방식</strong>: 흑돌이 먼저 착수하며, 흑돌과 백돌이 교대로 교차점에 돌을 놓습니다.
              </p>
              <p>
                • <strong>승리 조건</strong>: 가로, 세로, 대각선 중 어느 한 방향으로 연속 5개의 돌을 먼저 놓는 쪽이 승리합니다.
              </p>
              <p>
                • <strong>모드 전환</strong>: 상단 [vs AI / 로컬 2인] 버튼으로 혼자 AI와 대전하거나 친구와 번갈아 둘 수 있습니다.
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
