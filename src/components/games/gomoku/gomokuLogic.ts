export const BOARD_SIZE = 15;

export type CellValue = 0 | 1 | 2; // 0: empty, 1: black, 2: white
export type GomokuBoard = CellValue[][];

export interface WinResult {
  winner: 1 | 2;
  winningLine: [number, number][]; // List of 5 coordinates
}

export const createEmptyBoard = (): GomokuBoard =>
  Array(BOARD_SIZE).fill(0).map(() => Array(BOARD_SIZE).fill(0));

// Check if move results in 5 in a row
export const checkWin = (board: GomokuBoard, r: number, c: number): WinResult | null => {
  const player = board[r][c];
  if (player === 0) return null;

  const directions: [number, number][] = [
    [0, 1],  // Horizontal
    [1, 0],  // Vertical
    [1, 1],  // Diagonal down-right
    [-1, 1], // Diagonal up-right
  ];

  for (const [dr, dc] of directions) {
    const line: [number, number][] = [[r, c]];

    // Check forward
    for (let step = 1; step < 5; step++) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === player) {
        line.push([nr, nc]);
      } else {
        break;
      }
    }

    // Check backward
    for (let step = 1; step < 5; step++) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc] === player) {
        line.unshift([nr, nc]);
      } else {
        break;
      }
    }

    // 5 or more in a row
    if (line.length >= 5) {
      return { winner: player, winningLine: line };
    }
  }

  return null;
};

// Check if entire board is full
export const isBoardFull = (board: GomokuBoard): boolean => {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === 0) return false;
    }
  }
  return true;
};

// Pattern scoring for AI
const evaluateLine = (count: number, openEnds: number, isSelf: boolean): number => {
  if (count >= 5) return 100000;
  if (count === 4) {
    if (openEnds === 2) return isSelf ? 20000 : 15000; // Open 4: must win/block
    if (openEnds === 1) return isSelf ? 4000 : 3000;  // Half-open 4
  }
  if (count === 3) {
    if (openEnds === 2) return isSelf ? 3000 : 2500;  // Open 3
    if (openEnds === 1) return 300;
  }
  if (count === 2) {
    if (openEnds === 2) return 200;
    if (openEnds === 1) return 30;
  }
  if (count === 1) return 10;
  return 0;
};

// Evaluate score of a prospective move (r, c) for given player
const scorePoint = (board: GomokuBoard, r: number, c: number, player: 1 | 2): number => {
  const directions: [number, number][] = [
    [0, 1], [1, 0], [1, 1], [-1, 1]
  ];

  let totalScore = 0;

  for (const [dr, dc] of directions) {
    let count = 1;
    let openEnds = 0;

    // Forward
    let step = 1;
    while (true) {
      const nr = r + dr * step;
      const nc = c + dc * step;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) break;
      if (board[nr][nc] === player) {
        count++;
        step++;
      } else if (board[nr][nc] === 0) {
        openEnds++;
        break;
      } else {
        break; // Blocked by opponent
      }
    }

    // Backward
    step = 1;
    while (true) {
      const nr = r - dr * step;
      const nc = c - dc * step;
      if (nr < 0 || nr >= BOARD_SIZE || nc < 0 || nc >= BOARD_SIZE) break;
      if (board[nr][nc] === player) {
        count++;
        step++;
      } else if (board[nr][nc] === 0) {
        openEnds++;
        break;
      } else {
        break;
      }
    }

    totalScore += evaluateLine(count, openEnds, true);
  }

  return totalScore;
};

// Smart Gomoku AI (calculates best move for AI player, default 2: White)
export const calculateGomokuAiMove = (board: GomokuBoard, aiPlayer: 1 | 2 = 2): [number, number] | null => {
  const humanPlayer: 1 | 2 = aiPlayer === 1 ? 2 : 1;

  // If first move of game on empty board, take center (7, 7)
  let stoneCount = 0;
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== 0) stoneCount++;
    }
  }
  if (stoneCount === 0) {
    return [7, 7];
  }
  if (stoneCount === 1 && board[7][7] !== 0) {
    // If center taken, play adjacent
    return [8, 8];
  }

  let bestScore = -1;
  let bestMoves: [number, number][] = [];

  // Consider cells within 2 steps of an existing stone to save CPU
  const hasNeighbor = (r: number, c: number): boolean => {
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE) {
          if (board[nr][nc] !== 0) return true;
        }
      }
    }
    return false;
  };

  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] !== 0) continue;
      if (!hasNeighbor(r, c)) continue;

      // Score offense (AI advantage) and defense (blocking human)
      const attackScore = scorePoint(board, r, c, aiPlayer);
      const defenseScore = scorePoint(board, r, c, humanPlayer);

      // Defend with high urgency if opponent is forming 4 or open 3
      const combinedScore = attackScore * 1.1 + defenseScore;

      // Center proximity small tiebreaker
      const centerBonus = (7 - Math.abs(r - 7)) + (7 - Math.abs(c - 7));
      const finalScore = combinedScore + centerBonus * 0.5;

      if (finalScore > bestScore) {
        bestScore = finalScore;
        bestMoves = [[r, c]];
      } else if (Math.abs(finalScore - bestScore) < 1e-4) {
        bestMoves.push([r, c]);
      }
    }
  }

  if (bestMoves.length === 0) return null;
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
};
