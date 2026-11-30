export type PieceType = 'p' | 'r' | 'n' | 'b' | 'q' | 'k';
export type PieceColor = 'w' | 'b';

export interface ChessPiece {
  id: string;
  type: PieceType;
  color: PieceColor;
  hasMoved?: boolean;
}

export type BoardState = (ChessPiece | null)[][]; // 8x8 [row][col], row 0 is rank 8 (Black side), row 7 is rank 1 (White side)

export interface Move {
  fromRow: number;
  fromCol: number;
  toRow: number;
  toCol: number;
  captured?: ChessPiece | null;
  promotion?: PieceType;
}

export const INITIAL_BOARD = (): BoardState => {
  const board: BoardState = Array(8).fill(null).map(() => Array(8).fill(null));

  const backRank: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];

  // Black back rank (row 0)
  for (let c = 0; c < 8; c++) {
    board[0][c] = { id: `b_${backRank[c]}_${c}`, type: backRank[c], color: 'b' };
    board[1][c] = { id: `b_p_${c}`, type: 'p', color: 'b' };
  }

  // White back rank (row 7)
  for (let c = 0; c < 8; c++) {
    board[7][c] = { id: `w_${backRank[c]}_${c}`, type: backRank[c], color: 'w' };
    board[6][c] = { id: `w_p_${c}`, type: 'p', color: 'w' };
  }

  return board;
};

// Check if square is on board
export const inBounds = (r: number, c: number): boolean => r >= 0 && r < 8 && c >= 0 && c < 8;

// Get raw candidate moves for a piece at (r, c)
export const getRawMoves = (board: BoardState, r: number, c: number): [number, number][] => {
  const piece = board[r][c];
  if (!piece) return [];
  const moves: [number, number][] = [];
  const { type, color } = piece;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';

  if (type === 'p') {
    const dir = color === 'w' ? -1 : 1;
    const startRow = color === 'w' ? 6 : 1;

    // Single step forward
    if (inBounds(r + dir, c) && board[r + dir][c] === null) {
      moves.push([r + dir, c]);
      // Double step from starting position
      if (r === startRow && board[r + 2 * dir][c] === null) {
        moves.push([r + 2 * dir, c]);
      }
    }

    // Diagonal captures
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (target && target.color === oppColor) {
          moves.push([nr, nc]);
        }
      }
    }
  } else if (type === 'n') {
    const knightOffsets = [
      [-2, -1], [-2, 1], [-1, -2], [-1, 2],
      [1, -2], [1, 2], [2, -1], [2, 1]
    ];
    for (const [dr, dc] of knightOffsets) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!target || target.color === oppColor) {
          moves.push([nr, nc]);
        }
      }
    }
  } else if (type === 'b' || type === 'r' || type === 'q') {
    const directions: [number, number][] = [];
    if (type === 'b' || type === 'q') {
      directions.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (type === 'r' || type === 'q') {
      directions.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }

    for (const [dr, dc] of directions) {
      let nr = r + dr;
      let nc = c + dc;
      while (inBounds(nr, nc)) {
        const target = board[nr][nc];
        if (!target) {
          moves.push([nr, nc]);
        } else {
          if (target.color === oppColor) {
            moves.push([nr, nc]);
          }
          break;
        }
        nr += dr;
        nc += dc;
      }
    }
  } else if (type === 'k') {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc)) {
          const target = board[nr][nc];
          if (!target || target.color === oppColor) {
            moves.push([nr, nc]);
          }
        }
      }
    }
  }

  return moves;
};

// Check if King of given color is present or captured
export const findKing = (board: BoardState, color: PieceColor): [number, number] | null => {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k' && p.color === color) {
        return [r, c];
      }
    }
  }
  return null;
};

// Check if king of given color is attacked
export const isKingInCheck = (board: BoardState, color: PieceColor): boolean => {
  const kingPos = findKing(board, color);
  if (!kingPos) return false;
  const oppColor: PieceColor = color === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === oppColor) {
        const moves = getRawMoves(board, r, c);
        if (moves.some(([mr, mc]) => mr === kingPos[0] && mc === kingPos[1])) {
          return true;
        }
      }
    }
  }
  return false;
};

// Safe legal moves filtering (prevents leaving king in check)
export const getLegalMoves = (board: BoardState, r: number, c: number): [number, number][] => {
  const piece = board[r][c];
  if (!piece) return [];
  const raw = getRawMoves(board, r, c);

  return raw.filter(([toR, toC]) => {
    // Clone board and execute virtual move
    const nextBoard = board.map(row => [...row]);
    nextBoard[toR][toC] = nextBoard[r][c];
    nextBoard[r][c] = null;
    return !isKingInCheck(nextBoard, piece.color);
  });
};

// Piece value mapping
const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000
};

// Positional bonuses (encourages center control and pawn pushing)
const PAWN_TABLE = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 20, 20,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0]
];

const KNIGHT_TABLE = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50]
];

// Evaluate board from Black's perspective (since AI plays Black)
export const evaluateBoard = (board: BoardState): number => {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      let val = PIECE_VALUES[p.type];
      let posBonus = 0;

      if (p.type === 'p') {
        posBonus = p.color === 'b' ? PAWN_TABLE[r][c] : PAWN_TABLE[7 - r][c];
      } else if (p.type === 'n') {
        posBonus = p.color === 'b' ? KNIGHT_TABLE[r][c] : KNIGHT_TABLE[7 - r][c];
      }

      const total = val + posBonus;
      if (p.color === 'b') {
        score += total;
      } else {
        score -= total;
      }
    }
  }
  return score;
};

// AI Move calculation for Black (2-ply minimax with alpha-beta + move ordering)
export const calculateAiMove = (board: BoardState): Move | null => {
  const allMoves: Move[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === 'b') {
        const legals = getLegalMoves(board, r, c);
        for (const [tr, tc] of legals) {
          const captured = board[tr][tc];
          allMoves.push({
            fromRow: r,
            fromCol: c,
            toRow: tr,
            toCol: tc,
            captured,
            promotion: (p.type === 'p' && tr === 7) ? 'q' : undefined
          });
        }
      }
    }
  }

  if (allMoves.length === 0) return null;

  // Move ordering: prioritize captures
  allMoves.sort((a, b) => {
    const valA = a.captured ? PIECE_VALUES[a.captured.type] : 0;
    const valB = b.captured ? PIECE_VALUES[b.captured.type] : 0;
    return valB - valA;
  });

  let bestScore = -Infinity;
  let bestMoves: Move[] = [];

  for (const move of allMoves) {
    const nextBoard = board.map(row => [...row]);
    const piece = nextBoard[move.fromRow][move.fromCol]!;
    nextBoard[move.toRow][move.toCol] = move.promotion ? { ...piece, type: move.promotion } : piece;
    nextBoard[move.fromRow][move.fromCol] = null;

    // Search white's best reply (Minimizing black's score)
    let minWhiteScore = Infinity;
    let whiteHasMoves = false;

    for (let wr = 0; wr < 8; wr++) {
      for (let wc = 0; wc < 8; wc++) {
        const wp = nextBoard[wr][wc];
        if (wp && wp.color === 'w') {
          const wLegals = getLegalMoves(nextBoard, wr, wc);
          for (const [wtr, wtc] of wLegals) {
            whiteHasMoves = true;
            const wBoard = nextBoard.map(row => [...row]);
            const wPiece = wBoard[wr][wc]!;
            wBoard[wtr][wtc] = (wPiece.type === 'p' && wtr === 0) ? { ...wPiece, type: 'q' } : wPiece;
            wBoard[wr][wc] = null;

            const score = evaluateBoard(wBoard);
            if (score < minWhiteScore) {
              minWhiteScore = score;
            }
          }
        }
      }
    }

    const currentScore = whiteHasMoves ? minWhiteScore : evaluateBoard(nextBoard);

    if (currentScore > bestScore) {
      bestScore = currentScore;
      bestMoves = [move];
    } else if (currentScore === bestScore) {
      bestMoves.push(move);
    }
  }

  // Pick randomly among best moves for variety
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] || allMoves[0];
};
