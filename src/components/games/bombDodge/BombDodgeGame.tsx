import React, { useRef, useEffect, useState, useCallback } from 'react';
import { audio } from '../../../services/audioService';
import { authService } from '../../../services/authService';
import confetti from 'canvas-confetti';
import { RotateCcw, Home, Info, Shield, Heart, Pause, Play, Trophy } from 'lucide-react';

interface BombDodgeGameProps {
  onBackToLobby: () => void;
}

interface Bomb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  type: 'standard' | 'fast' | 'homing' | 'cluster';
  homingTimer?: number;
  color: string;
}

interface ShieldItem {
  id: number;
  x: number;
  y: number;
  radius: number;
  createdAt: number;
  duration: number; // Disappears after 10 seconds if not collected
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  color: string;
  radius: number;
  decay: number;
}

export const BombDodgeGame: React.FC<BombDodgeGameProps> = ({ onBackToLobby }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // React State for HUD & UI
  const [currentStage, setCurrentStage] = useState(1);
  const [hp, setHp] = useState(3);
  const [hasShield, setHasShield] = useState(false);
  const [timeLeft, setTimeLeft] = useState(12); // 12 seconds per stage
  const [isGameOver, setIsGameOver] = useState(false);
  const [isAllStagesCleared, setIsAllStagesCleared] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [shieldNotice, setShieldNotice] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [score, setScore] = useState(0);

  // Active Key states for visual WASD keyboard on HUD
  const [keysPressed, setKeysPressed] = useState<{ [key: string]: boolean }>({
    w: false,
    a: false,
    s: false,
    d: false,
  });

  // Game Engine Mutable State in Refs (to avoid closures in animation loop)
  const engineRef = useRef({
    player: {
      x: 320,
      y: 350,
      radius: 16,
      speed: 4.8,
      invulnerableUntil: 0,
      shieldActive: false,
      color: '#06b6d4',
    },
    bombs: [] as Bomb[],
    shieldItems: [] as ShieldItem[],
    particles: [] as Particle[],
    stage: 1,
    maxStages: 20,
    stageDuration: 12, // 12 seconds
    stageTimer: 12,
    hp: 3,
    score: 0,
    isGameOver: false,
    isCleared: false,
    isPaused: false,
    nextBombId: 1,
    nextShieldId: 1,
    lastBombSpawn: 0,
    lastShieldSpawn: 0,
    keys: {
      w: false,
      a: false,
      s: false,
      d: false,
    },
    lastFrameTime: performance.now(),
  });

  // Spawn shield item
  const spawnShield = useCallback((canvasWidth: number, canvasHeight: number) => {
    const margin = 40;
    const x = margin + Math.random() * (canvasWidth - margin * 2);
    const y = margin + Math.random() * (canvasHeight - margin * 2);
    engineRef.current.shieldItems.push({
      id: engineRef.current.nextShieldId++,
      x,
      y,
      radius: 14,
      createdAt: performance.now(),
      duration: 9000,
    });
  }, []);

  // Spawn bomb tailored for stage
  const spawnBomb = useCallback((canvasWidth: number, stage: number) => {
    const id = engineRef.current.nextBombId++;
    const x = 30 + Math.random() * (canvasWidth - 60);
    const y = -20;

    // Base speed scales with stage
    const baseSpeed = 2.4 + (stage - 1) * 0.28;
    const speedVariation = (Math.random() - 0.5) * 0.8;
    const vy = Math.max(2.0, baseSpeed + speedVariation);

    // Determine type
    let type: 'standard' | 'fast' | 'homing' | 'cluster' = 'standard';
    let radius = 10 + Math.random() * 6;
    let color = '#ef4444'; // Red

    const rand = Math.random();
    if (stage >= 5 && rand < 0.25) {
      type = 'cluster';
      radius = 16;
      color = '#f97316'; // Orange
    } else if (stage >= 8 && rand < 0.45) {
      type = 'homing';
      radius = 12;
      color = '#a855f7'; // Purple
    } else if (stage >= 3 && rand < 0.65) {
      type = 'fast';
      radius = 8;
      color = '#e11d48'; // Bright crimson
    }

    const vx = (Math.random() - 0.5) * (0.8 + stage * 0.12);

    engineRef.current.bombs.push({
      id,
      x,
      y,
      vx,
      vy: type === 'fast' ? vy * 1.35 : vy,
      radius,
      type,
      homingTimer: type === 'homing' ? 180 : 0, // Track for ~3 seconds
      color,
    });
  }, []);

  // Reset Game
  const resetGame = useCallback(() => {
    const canvas = canvasRef.current;
    const w = canvas ? canvas.width : 640;
    const h = canvas ? canvas.height : 520;

    engineRef.current.player.x = w / 2;
    engineRef.current.player.y = h * 0.75;
    engineRef.current.player.invulnerableUntil = 0;
    engineRef.current.player.shieldActive = false;
    engineRef.current.bombs = [];
    engineRef.current.shieldItems = [];
    engineRef.current.particles = [];
    engineRef.current.stage = 1;
    engineRef.current.stageTimer = engineRef.current.stageDuration;
    engineRef.current.hp = 3;
    engineRef.current.score = 0;
    engineRef.current.isGameOver = false;
    engineRef.current.isCleared = false;
    engineRef.current.isPaused = false;
    engineRef.current.lastBombSpawn = performance.now();
    engineRef.current.lastShieldSpawn = performance.now();

    setCurrentStage(1);
    setHp(3);
    setHasShield(false);
    setTimeLeft(engineRef.current.stageDuration);
    setIsGameOver(false);
    setIsAllStagesCleared(false);
    setIsPaused(false);
    setShieldNotice(null);
    setScore(0);
  }, []);

  // Toggle Pause
  const togglePause = useCallback(() => {
    engineRef.current.isPaused = !engineRef.current.isPaused;
    setIsPaused(engineRef.current.isPaused);
  }, []);

  // Keyboard Event Listeners for STRICT WASD CONTROLS
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Disallow arrow keys as character controls as requested ("마우스나 방향키가 아닌 오직 [W, A, S, D] 키를 이용해")
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        return;
      }

      if (e.code === 'KeyP') {
        togglePause();
        return;
      }

      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(key)) {
        e.preventDefault();
        engineRef.current.keys[key as 'w' | 'a' | 's' | 'd'] = true;
        setKeysPressed(prev => ({ ...prev, [key]: true }));
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd'].includes(key)) {
        e.preventDefault();
        engineRef.current.keys[key as 'w' | 'a' | 's' | 'd'] = false;
        setKeysPressed(prev => ({ ...prev, [key]: false }));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [togglePause]);

  // Main 60fps Game Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    engineRef.current.lastFrameTime = performance.now();

    const loop = (currentTime: number) => {
      animId = requestAnimationFrame(loop);

      const dt = Math.min((currentTime - engineRef.current.lastFrameTime) / 1000, 0.08);
      engineRef.current.lastFrameTime = currentTime;

      const engine = engineRef.current;
      const width = canvas.width;
      const height = canvas.height;

      // 1. If not paused and active, update physics
      if (!engine.isPaused && !engine.isGameOver && !engine.isCleared) {
        // Stage Timer countdown
        engine.stageTimer -= dt;
        setTimeLeft(Math.max(0, Math.ceil(engine.stageTimer)));
        engine.score += Math.round(dt * 10 * engine.stage);
        setScore(engine.score);

        // Stage Clear Transition!
        if (engine.stageTimer <= 0) {
          if (engine.stage >= engine.maxStages) {
            // Stage 20 Finished -> Ultimate Victory!
            engine.isCleared = true;
            setIsAllStagesCleared(true);
            authService.updateBombRecord(20, 500);
            audio.playWinFanfare();
            confetti({ particleCount: 200, spread: 100, origin: { y: 0.5 } });
          } else {
            // Next Stage!
            const clearedStage = engine.stage;
            engine.stage += 1;
            engine.stageTimer = engine.stageDuration;
            engine.bombs = []; // Clear board for stage advance
            setCurrentStage(engine.stage);
            authService.updateBombRecord(clearedStage, 50);
            audio.playStageClear();
            confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
          }
        }

        // Move Player with WASD
        const player = engine.player;
        let dx = 0;
        let dy = 0;
        if (engine.keys.w) dy -= 1;
        if (engine.keys.s) dy += 1;
        if (engine.keys.a) dx -= 1;
        if (engine.keys.d) dx += 1;

        if (dx !== 0 && dy !== 0) {
          dx *= 0.7071;
          dy *= 0.7071;
        }

        player.x += dx * player.speed;
        player.y += dy * player.speed;

        // Player Bounds
        player.x = Math.max(player.radius + 8, Math.min(width - player.radius - 8, player.x));
        player.y = Math.max(player.radius + 8, Math.min(height - player.radius - 8, player.y));

        // Thruster particles when moving
        if ((dx !== 0 || dy !== 0) && Math.random() < 0.6) {
          engine.particles.push({
            x: player.x - dx * 8 + (Math.random() - 0.5) * 6,
            y: player.y - dy * 8 + (Math.random() - 0.5) * 6,
            vx: -dx * 1.5 + (Math.random() - 0.5) * 0.5,
            vy: -dy * 1.5 + (Math.random() - 0.5) * 0.5,
            alpha: 0.8,
            color: player.shieldActive ? '#38bdf8' : '#06b6d4',
            radius: 3,
            decay: 0.04,
          });
        }

        // Bomb Spawning based on stage: higher stages spawn much faster!
        const spawnInterval = Math.max(160, 850 - (engine.stage - 1) * 36);
        if (currentTime - engine.lastBombSpawn > spawnInterval) {
          spawnBomb(width, engine.stage);
          // High stages occasionally spawn dual/triple bombs!
          if (engine.stage >= 10 && Math.random() < 0.4) {
            spawnBomb(width, engine.stage);
          }
          if (engine.stage >= 16 && Math.random() < 0.3) {
            spawnBomb(width, engine.stage);
          }
          engine.lastBombSpawn = currentTime;
        }

        // Shield Item Spawning: periodically every 14-20 seconds
        if (currentTime - engine.lastShieldSpawn > 14000) {
          if (engine.shieldItems.length < 2) {
            spawnShield(width, height);
          }
          engine.lastShieldSpawn = currentTime;
        }

        // Update Shield Items & Collection Check
        for (let i = engine.shieldItems.length - 1; i >= 0; i--) {
          const item = engine.shieldItems[i];
          // Check expiration
          if (currentTime - item.createdAt > item.duration) {
            engine.shieldItems.splice(i, 1);
            continue;
          }

          // Check Player Collision
          const dist = Math.hypot(player.x - item.x, player.y - item.y);
          if (dist < player.radius + item.radius) {
            // Player touched the shield item!
            engine.shieldItems.splice(i, 1);

            // [중복 무효화 룰]: 이미 쉴드를 보유하고 있는 상태에서 추가로 먹을 경우
            // 중복 적용되지 않고 무효 처리(쉴드 1개 유지)!
            if (player.shieldActive) {
              audio.playShieldDenied();
              setShieldNotice('🛡️ 쉴드 이미 보유 중! (중복 적용 불가)');
              setTimeout(() => setShieldNotice(null), 2500);
            } else {
              // 쉴드 새로 획득
              player.shieldActive = true;
              setHasShield(true);
              audio.playShieldPickup();
              setShieldNotice('✨ 쉴드 획득! 1회 피격 방어막 생성');
              setTimeout(() => setShieldNotice(null), 2000);

              // Crystalline particle burst
              for (let p = 0; p < 18; p++) {
                const angle = Math.random() * Math.PI * 2;
                const spd = 2 + Math.random() * 3;
                engine.particles.push({
                  x: player.x,
                  y: player.y,
                  vx: Math.cos(angle) * spd,
                  vy: Math.sin(angle) * spd,
                  alpha: 1.0,
                  color: '#38bdf8',
                  radius: 3.5,
                  decay: 0.03,
                });
              }
            }
          }
        }

        // Update Bombs
        for (let i = engine.bombs.length - 1; i >= 0; i--) {
          const b = engine.bombs[i];

          // Homing behavior
          if (b.type === 'homing' && b.homingTimer && b.homingTimer > 0) {
            b.homingTimer--;
            const angleToPlayer = Math.atan2(player.y - b.y, player.x - b.x);
            b.vx += Math.cos(angleToPlayer) * 0.12;
            b.vy += Math.sin(angleToPlayer) * 0.12;
            // Cap speed
            const currentSpeed = Math.hypot(b.vx, b.vy);
            if (currentSpeed > 4.5) {
              b.vx = (b.vx / currentSpeed) * 4.5;
              b.vy = (b.vy / currentSpeed) * 4.5;
            }
          }

          b.x += b.vx;
          b.y += b.vy;

          // Wall bouncing for bombs
          if (b.x - b.radius < 0 || b.x + b.radius > width) {
            b.vx = -b.vx;
          }

          // Out of screen at bottom
          if (b.y - b.radius > height) {
            engine.bombs.splice(i, 1);
            continue;
          }

          // Check Collision with Player
          const dist = Math.hypot(player.x - b.x, player.y - b.y);
          if (dist < player.radius + b.radius) {
            // Is player currently invulnerable?
            if (currentTime < player.invulnerableUntil) {
              // Ignore damage during invulnerability
              continue;
            }

            // Explosion Particles
            for (let p = 0; p < 24; p++) {
              const angle = Math.random() * Math.PI * 2;
              const spd = 2 + Math.random() * 4;
              engine.particles.push({
                x: b.x,
                y: b.y,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                alpha: 1.0,
                color: b.color,
                radius: 4,
                decay: 0.035,
              });
            }

            // Remove collided bomb
            engine.bombs.splice(i, 1);

            // Shield Absorb or HP Loss
            if (player.shieldActive) {
              // Shield absorbs the blow!
              player.shieldActive = false;
              setHasShield(false);
              player.invulnerableUntil = currentTime + 1200; // 1.2s grace
              audio.playExplosion();
              setShieldNotice('💥 쉴드가 폭탄을 방어하고 깨졌습니다!');
              setTimeout(() => setShieldNotice(null), 2000);
            } else {
              // Lose 1 HP
              engine.hp -= 1;
              setHp(engine.hp);
              player.invulnerableUntil = currentTime + 1800; // 1.8s invulnerability flash
              audio.playExplosion();

              if (engine.hp <= 0) {
                // Game Over!
                engine.isGameOver = true;
                setIsGameOver(true);
                audio.playGameOver();
              }
            }
          }
        }

        // Update Particles
        for (let i = engine.particles.length - 1; i >= 0; i--) {
          const p = engine.particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.alpha -= p.decay;
          if (p.alpha <= 0) {
            engine.particles.splice(i, 1);
          }
        }
      }

      // 2. Render Canvas Frame
      ctx.clearRect(0, 0, width, height);

      // Arena background: Dark cyber neon grid
      const arenaGrad = ctx.createLinearGradient(0, 0, 0, height);
      arenaGrad.addColorStop(0, '#0a0f1d');
      arenaGrad.addColorStop(1, '#050811');
      ctx.fillStyle = arenaGrad;
      ctx.fillRect(0, 0, width, height);

      // Grid Lines
      ctx.strokeStyle = 'rgba(6, 182, 212, 0.08)';
      ctx.lineWidth = 1;
      const gridSize = 40;
      for (let x = 0; x < width; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Arena Perimeter Neon Border
      ctx.strokeStyle = '#06b6d4';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, width - 8, height - 8);

      // Render Particles
      for (const p of engine.particles) {
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Render Shield Items (🛡️)
      for (const item of engine.shieldItems) {
        const pulse = Math.sin(currentTime * 0.006) * 2;
        ctx.save();
        // Glowing aura
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.radius + pulse, 0, Math.PI * 2);
        ctx.fill();

        // Inner Shield emblem
        ctx.fillStyle = '#ffffff';
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🛡️', item.x, item.y);
        ctx.restore();
      }

      // Render Bombs
      for (const b of engine.bombs) {
        ctx.save();
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fill();

        // Core highlight
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(b.x - b.radius * 0.25, b.y - b.radius * 0.25, b.radius * 0.35, 0, Math.PI * 2);
        ctx.fill();

        // Type decal
        if (b.type === 'homing') {
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius + 3, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Render Player Character
      const player = engine.player;
      const isInvuln = currentTime < player.invulnerableUntil;
      const flashVisible = isInvuln ? Math.floor(currentTime / 90) % 2 === 0 : true;

      if (flashVisible) {
        ctx.save();

        // Active Shield Dome
        if (player.shieldActive) {
          const shieldRadius = player.radius + 10;
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 3;
          ctx.shadowColor = '#06b6d4';
          ctx.shadowBlur = 16;
          ctx.beginPath();
          ctx.arc(player.x, player.y, shieldRadius, 0, Math.PI * 2);
          ctx.stroke();

          // Rotating energy nodes
          const spin = currentTime * 0.004;
          for (let i = 0; i < 3; i++) {
            const ang = spin + (i * Math.PI * 2) / 3;
            const nx = player.x + Math.cos(ang) * shieldRadius;
            const ny = player.y + Math.sin(ang) * shieldRadius;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(nx, ny, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Player Ship / Orb Body
        ctx.shadowColor = '#06b6d4';
        ctx.shadowBlur = 12;

        const pGrad = ctx.createRadialGradient(
          player.x - 4,
          player.y - 4,
          2,
          player.x,
          player.y,
          player.radius
        );
        pGrad.addColorStop(0, '#ffffff');
        pGrad.addColorStop(0.4, '#38bdf8');
        pGrad.addColorStop(1, '#0284c7');

        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
        ctx.fill();

        // Eye / Visor
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(player.x, player.y - 1, player.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(player.x, player.y - 1, player.radius * 0.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Pause Overlay
      if (engine.isPaused) {
        ctx.save();
        ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = '#38bdf8';
        ctx.font = 'bold 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('일시 정지 (PAUSED)', width / 2, height / 2);
        ctx.fillStyle = '#94a3b8';
        ctx.font = '14px sans-serif';
        ctx.fillText('P키를 누르거나 재생 버튼을 클릭하여 재개하세요', width / 2, height / 2 + 36);
        ctx.restore();
      }
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
    };
  }, [spawnBomb, spawnShield]);

  return (
    <div className="relative w-full min-h-[calc(100vh-64px)] flex flex-col items-center justify-center p-4 bg-slate-950 text-slate-100 select-none">
      {/* Top HUD */}
      <div className="w-full max-w-2xl flex items-center justify-between mb-3">
        {/* Stage & Progress */}
        <div className="flex items-center gap-4 bg-slate-900/90 border border-cyan-500/30 px-4 py-2 rounded-xl shadow-md">
          {/* Stage Badge */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-400">STAGE</span>
            <span className="text-base font-extrabold text-cyan-400">
              {currentStage} <span className="text-xs font-normal text-slate-500">/ 20</span>
            </span>
          </div>

          {/* Time Remaining */}
          <div className="flex items-center gap-1.5 border-l border-slate-700 pl-3">
            <span className="text-xs text-slate-400">생존:</span>
            <span
              className={`text-sm font-bold font-mono ${
                timeLeft <= 3 ? 'text-red-400 animate-pulse' : 'text-emerald-400'
              }`}
            >
              {timeLeft}초
            </span>
          </div>

          {/* HP Hearts */}
          <div className="flex items-center gap-1.5 border-l border-slate-700 pl-3">
            <span className="text-xs text-slate-400 mr-1">HP:</span>
            {[1, 2, 3].map(h => (
              <Heart
                key={h}
                className={`w-4 h-4 transition-transform ${
                  h <= hp ? 'text-red-500 fill-red-500 scale-100' : 'text-slate-700 scale-90'
                }`}
              />
            ))}
          </div>

          {/* Shield Status */}
          <div className="flex items-center gap-1 border-l border-slate-700 pl-3">
            <Shield
              className={`w-4 h-4 ${hasShield ? 'text-cyan-400 fill-cyan-400/40' : 'text-slate-600'}`}
            />
            <span
              className={`text-xs font-semibold ${hasShield ? 'text-cyan-300' : 'text-slate-600'}`}
            >
              {hasShield ? '쉴드 1' : '없음'}
            </span>
          </div>
        </div>

        {/* Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={togglePause}
            className="p-2 rounded-xl bg-slate-900 border border-slate-700 hover:border-cyan-500/50 text-slate-300 hover:text-cyan-400 transition-colors"
            title="일시정지 (P)"
          >
            {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>

          <button
            onClick={resetGame}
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

      {/* Shield Event Toast Notification */}
      {shieldNotice && (
        <div className="absolute top-16 z-30 bg-slate-900/95 border border-cyan-400 text-cyan-200 px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-xl backdrop-blur-md animate-bounce">
          <Shield className="w-4 h-4 text-cyan-400" />
          {shieldNotice}
        </div>
      )}

      {/* Main Game Canvas with Neon Frame */}
      <div className="relative rounded-2xl p-1 bg-gradient-to-br from-cyan-500/30 via-slate-800/80 to-purple-500/30 shadow-2xl shadow-cyan-950/40">
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className="rounded-xl max-w-[92vw] max-h-[66vh] aspect-[4/3] object-contain"
        />

        {/* Game Over Modal Overlay */}
        {isGameOver && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center p-6 text-center z-40">
            <div className="text-4xl mb-2">💥</div>
            <h2 className="text-2xl font-black text-red-500 mb-1">GAME OVER</h2>
            <p className="text-sm text-slate-300 mb-2">목숨이 모두 소진되었습니다.</p>
            <div className="text-xs text-slate-400 mb-6 bg-slate-900/80 px-4 py-2 rounded-lg border border-slate-800">
              도달 스테이지: <strong className="text-cyan-400 font-bold">{currentStage}단계</strong> • 점수: <strong className="text-amber-400">{score}점</strong>
            </div>
            <button
              onClick={resetGame}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-amber-600 hover:from-red-500 hover:to-amber-500 text-white font-bold text-sm shadow-lg transition-transform active:scale-95"
            >
              <RotateCcw className="w-4 h-4" /> 다시 도전하기
            </button>
          </div>
        )}

        {/* All 20 Stages Cleared Modal Overlay */}
        {isAllStagesCleared && (
          <div className="absolute inset-0 bg-slate-950/90 backdrop-blur-sm rounded-xl flex flex-col items-center justify-center p-6 text-center z-40">
            <Trophy className="w-16 h-16 text-amber-400 mb-3 animate-bounce" />
            <h2 className="text-3xl font-black bg-gradient-to-r from-amber-300 via-cyan-400 to-purple-400 bg-clip-text text-transparent mb-1">
              MISSION COMPLETE!
            </h2>
            <p className="text-sm text-cyan-200 mb-2">20개 모든 스테이지를 완전히 정복하셨습니다!</p>
            <div className="text-xs text-slate-300 mb-6 bg-slate-900/80 px-4 py-2 rounded-lg border border-cyan-500/30">
              최종 점수: <strong className="text-amber-400 font-bold text-sm">{score}점</strong> • 마스터 서바이벌 달성
            </div>
            <button
              onClick={resetGame}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-bold text-sm shadow-lg transition-transform active:scale-95"
            >
              <RotateCcw className="w-4 h-4" /> 처음부터 다시하기
            </button>
          </div>
        )}
      </div>

      {/* Bottom Footer: WASD Controls Visualizer & Rules */}
      <div className="mt-3 flex items-center justify-between w-full max-w-2xl px-2">
        {/* WASD Indicator Keyboard */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400 hidden sm:inline">전용 컨트롤:</span>
          <div className="flex items-center gap-1">
            <kbd
              className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                keysPressed.w
                  ? 'bg-cyan-500 border-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/50'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              W
            </kbd>
            <kbd
              className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                keysPressed.a
                  ? 'bg-cyan-500 border-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/50'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              A
            </kbd>
            <kbd
              className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                keysPressed.s
                  ? 'bg-cyan-500 border-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/50'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              S
            </kbd>
            <kbd
              className={`w-7 h-7 flex items-center justify-center rounded-lg border text-xs font-bold transition-all ${
                keysPressed.d
                  ? 'bg-cyan-500 border-cyan-300 text-slate-950 shadow-lg shadow-cyan-500/50'
                  : 'bg-slate-900 border-slate-700 text-slate-300'
              }`}
            >
              D
            </kbd>
          </div>
          <span className="text-[11px] text-slate-500 hidden md:inline">
            (오직 W, A, S, D 키로만 이동 가능)
          </span>
        </div>

        <button
          onClick={() => setShowHelp(true)}
          className="flex items-center gap-1 text-xs text-slate-400 hover:text-cyan-400 transition-colors"
        >
          <Info className="w-3.5 h-3.5" />
          규칙 설명
        </button>
      </div>

      {/* Help Modal */}
      {showHelp && (
        <div className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-cyan-500/40 rounded-2xl p-6 max-w-md w-full shadow-2xl">
            <h3 className="text-lg font-bold text-cyan-400 mb-3 flex items-center gap-2">
              <Info className="w-5 h-5" /> 폭탄 피하기 상세 규칙
            </h3>
            <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
              <p>
                • <strong>조작법</strong>: 마우스나 방향키가 아닌 <strong>오직 [W, A, S, D] 키</strong>로만 상하좌우 이동합니다.
              </p>
              <p>
                • <strong>1~20 스테이지</strong>: 각 단계별로 12초간 생존하면 다음 스테이지로 진입합니다. 스테이지가 오를수록 폭탄의 낙하 속도와 유도/클러스터 폭탄 스폰율이 급격히 증가합니다.
              </p>
              <p>
                • <strong>목숨(HP) 시스템</strong>: 기본 3개의 목숨(❤️)이 주어지며, 폭탄에 부딪히면 1개가 차감됩니다. 3개가 모두 소진되면 게임 오버됩니다.
              </p>
              <p>
                • <strong>쉴드(🛡️) 및 중복 무효화 룰</strong>:
                <br />- 필드에 생성되는 쉴드를 획득하면 폭탄 피격 1회를 막아주는 보호막이 생깁니다.
                <br />- <strong>이미 쉴드를 보유한 상태에서 추가 쉴드를 획득하면 중복 적용되지 않고 무효 처리</strong>(쉴드 1개 유지)됩니다.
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
