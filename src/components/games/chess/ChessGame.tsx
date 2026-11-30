import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  BoardState,
  ChessPiece,
  INITIAL_BOARD,
  calculateAiMove,
  findKing,
  getLegalMoves,
  isKingInCheck,
} from './chessLogic';
import { Chess3DScene } from './chess3DScene';
import { audio } from '../../../services/audioService';
import { authService } from '../../../services/authService';
import confetti from 'canvas-confetti';
import { Camera, RotateCcw, Home, Info, ShieldAlert, Cpu, User } from 'lucide-react';

interface ChessGameProps {
  onBackToLobby: () => void;
}

export const ChessGame: React.FC<ChessGameProps> = ({ onBackToLobby }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<Chess3DScene | null>(null);

  const [board, setBoard] = useState<BoardState>(INITIAL_BOARD);
  const [turn, setTurn] = useState<'w' | 'b'>('w');
  const [selectedSquare, setSelectedSquare] = useState<[number, number] | null>(null);
  const [legalMoves, setLegalMoves] = useState<[number, number][]>([]);
  const [capturedByWhite, setCapturedByWhite] = useState<ChessPiece[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<ChessPiece[]>([]);
  const [winner, setWinner] = useState<'w' | 'b' | 'draw' | null>(null);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [isCheck, setIsCheck] = useState(false);
  const [moveCount, setMoveCount] = useState(0);
  const [showHelp, setShowHelp] = useState(false);

  // Mutable ref holding current state to eliminate stale closures in 3D callbacks
  const gameStateRef = useRef({
    board,
    turn,
    selectedSquare,
    legalMoves,
    winner,
    isAiThinking,
  });

  useEffect(() => {
    gameStateRef.current = {
      board,
      turn,
      selectedSquare,
      legalMoves,
      winner,
      isAiThinking,
    };
  });

  // Sync scene highlights
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.setHighlights(selectedSquare, legalMoves);
    }
  }, [selectedSquare, legalMoves]);

  // Restart game
  const resetGame = useCallback(() => {
    const fresh = INITIAL_BOARD();
    setBoard(fresh);
    setTurn('w');
    setSelectedSquare(null);
    setLegalMoves([]);
    setCapturedByWhite([]);
    setCapturedByBlack([]);
    setWinner(null);
    setIsAiThinking(false);
    setIsCheck(false);
    setMoveCount(0);

    if (sceneRef.current) {
      sceneRef.current.updateBoard(fresh);
      sceneRef.current.setHighlights(null, []);
      sceneRef.current.resetCamera();
    }
  }, []);

  // Handle cell click from 3D raycaster
  const handleSquareClick = useCallback((row: number, col: number) => {
    const {
      board: currentBoard,
      turn: currentTurn,
      selectedSquare: currentSelected,
      legalMoves: currentLegals,
      winner: currentWinner,
      isAiThinking: currentAiThinking,
    } = gameStateRef.current;

    if (currentWinner || currentAiThinking || currentTurn !== 'w') return;

    const currentPiece = currentBoard[row][col];

    // If a piece is already selected and clicked cell is one of the legal moves -> Execute Move!
    if (currentSelected) {
      const [selR, selC] = currentSelected;
      const isLegal = currentLegals.some(([mr, mc]) => mr === row && mc === col);

      if (isLegal) {
        // Execute White Move
        const movingPiece = currentBoard[selR][selC]!;
        const targetPiece = currentBoard[row][col];

        const newBoard = currentBoard.map(r => [...r]);
        // Promotion: White pawn reaching row 0
        const isPromotion = movingPiece.type === 'p' && row === 0;
        newBoard[row][col] = isPromotion ? { ...movingPiece, type: 'q' } : movingPiece;
        newBoard[selR][selC] = null;

        if (targetPiece) {
          audio.playCapture();
          setCapturedByWhite(prev => [...prev, targetPiece]);
        } else {
          audio.playChessMove();
        }

        // Clear selection immediately
        setSelectedSquare(null);
        setLegalMoves([]);
        if (sceneRef.current) {
          sceneRef.current.setHighlights(null, []);
          sceneRef.current.animateMove(selR, selC, row, col, () => {
            if (sceneRef.current) {
              sceneRef.current.updateBoard(newBoard);
            }
          });
        }

        setBoard(newBoard);
        setMoveCount(prev => prev + 1);

        // Check if Black king is captured
        const blackKing = findKing(newBoard, 'b');
        if (!blackKing) {
          setWinner('w');
          authService.recordWin('chess', 300);
          audio.playWinFanfare();
          confetti({ particleCount: 120, spread: 70, origin: { y: 0.6 } });
          return;
        }

        const inCheck = isKingInCheck(newBoard, 'b');
        setIsCheck(inCheck);

        // Switch to AI turn
        setTurn('b');
        return;
      }

      // If clicked another own piece, switch selection!
      if (currentPiece && currentPiece.color === 'w') {
        const moves = getLegalMoves(currentBoard, row, col);
        setSelectedSquare([row, col]);
        setLegalMoves(moves);
        if (sceneRef.current) {
          sceneRef.current.setHighlights([row, col], moves);
        }
        audio.playClick();
        return;
      }

      // Deselect if clicked empty non-legal tile
      setSelectedSquare(null);
      setLegalMoves([]);
      if (sceneRef.current) {
        sceneRef.current.setHighlights(null, []);
      }
      return;
    }

    // Initial piece selection: clicked own piece
    if (currentPiece && currentPiece.color === 'w') {
      const moves = getLegalMoves(currentBoard, row, col);
      setSelectedSquare([row, col]);
      setLegalMoves(moves);
      if (sceneRef.current) {
        sceneRef.current.setHighlights([row, col], moves);
      }
      audio.playClick();
    }
  }, []);

  // Initialize Three.js scene once
  useEffect(() => {
    if (!mountRef.current) return;

    const scene = new Chess3DScene(mountRef.current, {
      onSquareClicked: (r, c) => {
        handleSquareClick(r, c);
      },
    });

    scene.updateBoard(board);
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, [handleSquareClick]);

  // AI Turn handler (Black)
  useEffect(() => {
    if (turn === 'b' && !winner) {
      setIsAiThinking(true);

      const timer = setTimeout(() => {
        const currentBoard = gameStateRef.current.board;
        const aiMove = calculateAiMove(currentBoard);

        if (!aiMove) {
          // Black has no moves -> White wins or Stalemate
          setWinner('w');
          authService.recordWin('chess', 300);
          audio.playWinFanfare();
          setIsAiThinking(false);
          return;
        }

        const { fromRow, fromCol, toRow, toCol, captured, promotion } = aiMove;
        const movingPiece = currentBoard[fromRow][fromCol]!;

        const newBoard = currentBoard.map(r => [...r]);
        newBoard[toRow][toCol] = promotion ? { ...movingPiece, type: promotion } : movingPiece;
        newBoard[fromRow][fromCol] = null;

        if (captured) {
          audio.playCapture();
          setCapturedByBlack(prev => [...prev, captured]);
        } else {
          audio.playChessMove();
        }

        if (sceneRef.current) {
          sceneRef.current.animateMove(fromRow, fromCol, toRow, toCol, () => {
            if (sceneRef.current) {
              sceneRef.current.updateBoard(newBoard);
            }
          });
        }

        setBoard(newBoard);
        setMoveCount(prev => prev + 1);
        setIsAiThinking(false);

        // Check if White king is captured
        const whiteKing = findKing(newBoard, 'w');
        if (!whiteKing) {
          setWinner('b');
          audio.playGameOver();
          return;
        }

        const whiteInCheck = isKingInCheck(newBoard, 'w');
        setIsCheck(whiteInCheck);

        // Check if White has legal moves
        let whiteHasLegal = false;
        for (let r = 0; r < 8; r++) {
          for (let c = 0; c < 8; c++) {
            if (newBoard[r][c]?.color === 'w') {
              if (getLegalMoves(newBoard, r, c).length > 0) {
                whiteHasLegal = true;
                break;
              }
            }
          }
          if (whiteHasLegal) break;
        }

        if (!whiteHasLegal) {
          if (whiteInCheck) {
            setWinner('b');
            audio.playGameOver();
          } else {
            setWinner('draw');
          }
          return;
        }

        setTurn('w');
      }, 500);

      return () => clearTimeout(timer);
    }
  }, [turn, winner]);

  // Symbol helper for captured piece display
  const getPieceSymbol = (type: string, color: string) => {
    const symbols: Record<string, string> = {
      p: '♟',
      r: '♜',
      n: '♞',
      b: '♝',
      q: '♛',
      k: '♚',
    };
    return (
      <span className={color === 'w' ? 'text-slate-100' : 'text-amber-400 font-bold'}>
        {symbols[type] || ''}
      </span>
    );
  };

  return (
    <div className="relative w-full h-[calc(100vh-64px)] overflow-hidden bg-slate-950 select-none">
      {/* 3D WebGL Canvas Container */}
      <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Top HUD: Status Bar */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
        {/* Turn & Status Badge */}
        <div className="pointer-events-auto flex items-center gap-3 bg-slate-900/90 border border-cyan-500/30 backdrop-blur-md px-4 py-2.5 rounded-xl shadow-lg shadow-cyan-950/40">
          <div className="flex items-center gap-2">
            {turn === 'w' ? (
              <User className="w-5 h-5 text-cyan-400" />
            ) : (
              <Cpu className="w-5 h-5 text-purple-400 animate-spin" />
            )}
            <span className="text-sm font-semibold text-slate-200">
              {winner === 'w'
                ? '🏆 승리! (플레이어 백)'
                : winner === 'b'
                ? '💀 패배! (AI 흑)'
                : winner === 'draw'
                ? '🤝 무승부 (스테일메이트)'
                : turn === 'w'
                ? '당신의 턴 (플레이어 백)'
                : 'AI 연산 중... (흑)'}
            </span>
          </div>

          {isCheck && !winner && (
            <div className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/50 text-red-400 text-xs font-bold">
              <ShieldAlert className="w-3.5 h-3.5" />
              체크! (Check)
            </div>
          )}

          <div className="text-xs text-slate-400 border-l border-slate-700 pl-3">
            수: {moveCount}
          </div>
        </div>

        {/* Action Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => setShowHelp(true)}
            className="p-2.5 rounded-xl bg-slate-900/90 border border-slate-700 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-400 transition-colors shadow-md"
            title="게임 도움말"
          >
            <Info className="w-5 h-5" />
          </button>
          <button
            onClick={resetGame}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-amber-500/40 hover:bg-amber-500/20 text-amber-300 text-sm font-medium transition-all shadow-md"
          >
            <RotateCcw className="w-4 h-4" />
            리셋
          </button>
          <button
            onClick={onBackToLobby}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-cyan-500/40 hover:bg-cyan-500/20 text-cyan-300 text-sm font-medium transition-all shadow-md"
          >
            <Home className="w-4 h-4" />
            메인으로
          </button>
        </div>
      </div>

      {/* Captured Pieces Panel (Left Side) */}
      <div className="absolute left-4 top-20 pointer-events-none hidden md:flex flex-col gap-2 max-w-[200px]">
        {/* Captured by White */}
        <div className="bg-slate-900/80 border border-slate-800 backdrop-blur-sm p-2.5 rounded-xl text-xs">
          <div className="text-slate-400 font-medium mb-1">백(당신)이 잡은 기물:</div>
          <div className="flex flex-wrap gap-1 text-lg">
            {capturedByWhite.length === 0 ? (
              <span className="text-slate-600 text-xs">없음</span>
            ) : (
              capturedByWhite.map((p, i) => (
                <span key={i}>{getPieceSymbol(p.type, 'b')}</span>
              ))
            )}
          </div>
        </div>

        {/* Captured by Black */}
        <div className="bg-slate-900/80 border border-slate-800 backdrop-blur-sm p-2.5 rounded-xl text-xs">
          <div className="text-slate-400 font-medium mb-1">흑(AI)이 잡은 기물:</div>
          <div className="flex flex-wrap gap-1 text-lg">
            {capturedByBlack.length === 0 ? (
              <span className="text-slate-600 text-xs">없음</span>
            ) : (
              capturedByBlack.map((p, i) => (
                <span key={i}>{getPieceSymbol(p.type, 'w')}</span>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Bottom Camera View Dock */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 bg-slate-900/90 border border-slate-700/60 backdrop-blur-md px-3 py-2 rounded-2xl shadow-xl">
        <div className="flex items-center gap-1.5 px-2 text-xs font-semibold text-slate-400 border-r border-slate-800">
          <Camera className="w-3.5 h-3.5 text-cyan-400" />
          시점
        </div>
        <button
          onClick={() => sceneRef.current?.setCameraView('white')}
          className="px-3 py-1 text-xs rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 transition-colors"
        >
          백 기본 시점
        </button>
        <button
          onClick={() => sceneRef.current?.setCameraView('iso')}
          className="px-3 py-1 text-xs rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 transition-colors"
        >
          입체 각도 (Iso)
        </button>
        <button
          onClick={() => sceneRef.current?.setCameraView('top')}
          className="px-3 py-1 text-xs rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 transition-colors"
        >
          탑뷰 (2D 느낌)
        </button>
        <button
          onClick={() => sceneRef.current?.setCameraView('black')}
          className="px-3 py-1 text-xs rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 transition-colors"
        >
          흑 시점
        </button>
      </div>

      {/* Help Modal */}
      {showHelp && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
              <Info className="w-5 h-5" /> 3D 체스 가이드
            </h3>
            <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              <p>
                • <strong>조작법</strong>: 3D 기물을 클릭하면 이동 가능한 위치에 <strong>녹색 하이라이트 링</strong>이 나타납니다. 해당 링이나 타일을 클릭하면 즉시 이동 및 캡처됩니다.
              </p>
              <p>
                • <strong>카메라 회전</strong>: 마우스 드래그로 360° 자유 회전하고, 휠 스크롤로 확대/축소할 수 있습니다.
              </p>
              <p>
                • <strong>1v1 턴제</strong>: 당신(백 / White)과 AI(흑 / Black)가 1수씩 번갈아 가며 플레이합니다.
              </p>
              <p>
                • <strong>승리 조건</strong>: 상대방의 킹을 외통수(체크메이트)에 빠뜨리거나 킹을 캡처하면 승리합니다.
              </p>
            </div>
            <button
              onClick={() => setShowHelp(false)}
              className="mt-6 w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold hover:from-cyan-400 hover:to-blue-500 transition-all"
            >
              확인
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
