export type StoneColor = 0 | 1 | 2; // 0: empty, 1: black, 2: white
export type BadukBoard = StoneColor[][];

export interface Group {
  color: 1 | 2;
  stones: [number, number][];
  liberties: Set<string>; // 'r,c' formatted liberties
}

// Find all connected groups on board
export const findGroups = (board: BadukBoard, size: number): Group[] => {
  const visited: boolean[][] = Array(size).fill(false).map(() => Array(size).fill(false));
  const groups: Group[] = [];

  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const color = board[r][c];
      if (color === 0 || visited[r][c]) continue;

      const groupStones: [number, number][] = [];
      const liberties = new Set<string>();
      const queue: [number, number][] = [[r, c]];
      visited[r][c] = true;

      while (queue.length > 0) {
        const [currR, currC] = queue.shift()!;
        groupStones.push([currR, currC]);

        for (const [dr, dc] of directions) {
          const nr = currR + dr;
          const nc = currC + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            if (board[nr][nc] === 0) {
              liberties.add(`${nr},${nc}`);
            } else if (board[nr][nc] === color && !visited[nr][nc]) {
              visited[nr][nc] = true;
              queue.push([nr, nc]);
            }
          }
        }
      }

      groups.push({
        color: color as 1 | 2,
        stones: groupStones,
        liberties
      });
    }
  }

  return groups;
};

// Execute move and handle captures. Returns null if move is illegal (suicide or ko)
export const playBadukMove = (
  board: BadukBoard,
  size: number,
  r: number,
  c: number,
  color: 1 | 2,
  koPoint: [number, number] | null
): {
  newBoard: BadukBoard;
  capturedCount: number;
  capturedStones: [number, number][];
  newKoPoint: [number, number] | null;
} | null => {
  // Must be empty
  if (board[r][c] !== 0) return null;

  // Cannot play on Ko point
  if (koPoint && koPoint[0] === r && koPoint[1] === c) {
    return null;
  }

  const oppColor: 1 | 2 = color === 1 ? 2 : 1;
  const nextBoard = board.map(row => [...row]);
  nextBoard[r][c] = color;

  // 1. Check if any opponent groups adjacent to this move lose all liberties (captured)
  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  let capturedStones: [number, number][] = [];

  const groupsAfter = findGroups(nextBoard, size);
  for (const group of groupsAfter) {
    if (group.color === oppColor && group.liberties.size === 0) {
      capturedStones.push(...group.stones);
    }
  }

  // Remove captured stones
  for (const [cr, cc] of capturedStones) {
    nextBoard[cr][cc] = 0;
  }

  // 2. Suicide Check: Now check own group liberties
  const groupsAfterCapture = findGroups(nextBoard, size);
  const ownGroup = groupsAfterCapture.find(g =>
    g.stones.some(([gr, gc]) => gr === r && gc === c)
  );

  if (!ownGroup || ownGroup.liberties.size === 0) {
    // Suicide move without capture is forbidden in Go
    return null;
  }

  // 3. Ko Point detection: exactly 1 stone captured, and the placed stone has exactly 1 liberty
  let nextKo: [number, number] | null = null;
  if (capturedStones.length === 1 && ownGroup.stones.length === 1 && ownGroup.liberties.size === 1) {
    nextKo = capturedStones[0];
  }

  return {
    newBoard: nextBoard,
    capturedCount: capturedStones.length,
    capturedStones,
    newKoPoint: nextKo,
  };
};

// Calculate territory score (Chinese / Area scoring heuristic)
export const calculateTerritory = (board: BadukBoard, size: number) => {
  const visited: boolean[][] = Array(size).fill(false).map(() => Array(size).fill(false));
  const territoryMap: (0 | 1 | 2)[][] = Array(size).fill(0).map(() => Array(size).fill(0));

  let blackTerritory = 0;
  let whiteTerritory = 0;

  const directions = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== 0 || visited[r][c]) continue;

      const emptyPoints: [number, number][] = [];
      const queue: [number, number][] = [[r, c]];
      visited[r][c] = true;
      let touchesBlack = false;
      let touchesWhite = false;

      while (queue.length > 0) {
        const [currR, currC] = queue.shift()!;
        emptyPoints.push([currR, currC]);

        for (const [dr, dc] of directions) {
          const nr = currR + dr;
          const nc = currC + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            if (board[nr][nc] === 1) touchesBlack = true;
            else if (board[nr][nc] === 2) touchesWhite = true;
            else if (board[nr][nc] === 0 && !visited[nr][nc]) {
              visited[nr][nc] = true;
              queue.push([nr, nc]);
            }
          }
        }
      }

      if (touchesBlack && !touchesWhite) {
        blackTerritory += emptyPoints.length;
        emptyPoints.forEach(([er, ec]) => {
          territoryMap[er][ec] = 1;
        });
      } else if (touchesWhite && !touchesBlack) {
        whiteTerritory += emptyPoints.length;
        emptyPoints.forEach(([er, ec]) => {
          territoryMap[er][ec] = 2;
        });
      }
    }
  }

  // Count active stones
  let blackStones = 0;
  let whiteStones = 0;
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] === 1) blackStones++;
      if (board[r][c] === 2) whiteStones++;
    }
  }

  return {
    blackScore: blackTerritory + blackStones,
    whiteScore: whiteTerritory + whiteStones + 6.5, // 6.5 Komi
    blackTerritory,
    whiteTerritory,
    territoryMap,
  };
};

// Baduk AI Algorithm (White = 2)
export const calculateBadukAiMove = (
  board: BadukBoard,
  size: number,
  koPoint: [number, number] | null
): [number, number] | null => {
  const groups = findGroups(board, size);
  const candidates: { r: number; c: number; score: number }[] = [];

  // Check 1: Immediate Capture of Black groups in Atari
  for (const group of groups) {
    if (group.color === 1 && group.liberties.size === 1) {
      const libStr = Array.from(group.liberties)[0];
      const [lr, lc] = libStr.split(',').map(Number);
      const test = playBadukMove(board, size, lr, lc, 2, koPoint);
      if (test && test.capturedCount > 0) {
        return [lr, lc]; // Immediate capture!
      }
    }
  }

  // Check 2: Emergency Defense of White groups in Atari
  for (const group of groups) {
    if (group.color === 2 && group.liberties.size === 1) {
      const libStr = Array.from(group.liberties)[0];
      const [lr, lc] = libStr.split(',').map(Number);
      const test = playBadukMove(board, size, lr, lc, 2, koPoint);
      if (test) {
        const afterGroups = findGroups(test.newBoard, size);
        const savedGroup = afterGroups.find(g => g.stones.some(([sr, sc]) => sr === lr && sc === lc));
        if (savedGroup && savedGroup.liberties.size > 1) {
          candidates.push({ r: lr, c: lc, score: 50000 + group.stones.length * 200 });
        }
      }
    }
  }

  // Check 3: General positional & tactical evaluation
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (board[r][c] !== 0) continue;

      // Must be a valid legal move
      const result = playBadukMove(board, size, r, c, 2, koPoint);
      if (!result) continue;

      let score = 0;

      // Bonus for captures
      if (result.capturedCount > 0) {
        score += 20000 * result.capturedCount;
      }

      const groupsAfter = findGroups(result.newBoard, size);
      const myGroup = groupsAfter.find(g => g.stones.some(([gr, gc]) => gr === r && gc === c));
      if (!myGroup) continue;

      const myLibs = myGroup.liberties.size;
      // Penalty if placed in self-atari
      if (myLibs === 1) {
        score -= 10000;
      } else {
        score += myLibs * 150;
      }

      // Check if this move puts an opponent group in Atari
      for (const g of groupsAfter) {
        if (g.color === 1 && g.liberties.size === 1) {
          score += 4000;
        }
      }

      // Adjacency / Contact bonus
      let adjWhite = 0;
      let adjBlack = 0;
      const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
          if (board[nr][nc] === 2) adjWhite++;
          if (board[nr][nc] === 1) adjBlack++;
        }
      }
      score += adjWhite * 200 + adjBlack * 150;

      // 3rd & 4th Line territorial preference (Gold lines in Go)
      const distFromEdgeR = Math.min(r, size - 1 - r);
      const distFromEdgeC = Math.min(c, size - 1 - c);
      if ((distFromEdgeR === 2 || distFromEdgeR === 3) && (distFromEdgeC === 2 || distFromEdgeC === 3)) {
        score += 300;
      } else if (distFromEdgeR === 0 || distFromEdgeC === 0) {
        // 1st line (edge) is usually bad in opening unless capturing
        score -= 200;
      }

      // Star point bonus
      const isStar = (r === 3 || r === size - 4 || r === Math.floor(size / 2)) &&
                     (c === 3 || c === size - 4 || c === Math.floor(size / 2));
      if (isStar) score += 250;

      candidates.push({ r, c, score });
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => b.score - a.score);
  // Pick among top 3 scoring moves to vary play
  const topCount = Math.min(3, candidates.length);
  const best = candidates[Math.floor(Math.random() * topCount)];
  return [best.r, best.c];
};
