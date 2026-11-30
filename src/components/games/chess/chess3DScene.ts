import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { BoardState, PieceColor, PieceType } from './chessLogic';

export interface SceneCallbacks {
  onSquareClicked: (row: number, col: number) => void;
}

export class Chess3DScene {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private animFrameId: number = 0;
  private raycaster: THREE.Raycaster;
  private mouse: THREE.Vector2;
  private callbacks: SceneCallbacks;

  // Scene groups
  private boardGroup: THREE.Group;
  private piecesGroup: THREE.Group;
  private highlightGroup: THREE.Group;
  private hitTestGroup: THREE.Group;

  // Meshes & references
  private tileMeshes: { mesh: THREE.Mesh; row: number; col: number }[] = [];
  private pieceObjects: Map<string, THREE.Group> = new Map();
  private hitBoxes: THREE.Mesh[] = [];

  // Interaction pointer tracking (to differentiate click vs drag)
  private pointerDownPos = { x: 0, y: 0, time: 0 };

  // State
  private selectedSquare: [number, number] | null = null;
  private legalMoves: [number, number][] = [];
  private currentBoard: BoardState | null = null;

  // Active move animation
  private activeAnimation: {
    group: THREE.Group;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTime: number;
    duration: number;
    onComplete?: () => void;
  } | null = null;

  private isDisposed = false;

  constructor(container: HTMLElement, callbacks: SceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // 1. Scene
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070b14);
    this.scene.fog = new THREE.FogExp2(0x070b14, 0.02);

    // 2. Camera
    const aspect = container.clientWidth / (container.clientHeight || 1);
    this.camera = new THREE.PerspectiveCamera(45, aspect, 0.1, 100);
    this.camera.position.set(0, 9.8, 8.8); // Front-angled view of White side

    // 3. Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // 4. Orbit Controls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.05;
    this.controls.minDistance = 4.5;
    this.controls.maxDistance = 22;
    this.controls.target.set(0, 0, 0);

    // 5. Lighting
    this.setupLighting();

    // 6. Groups
    this.boardGroup = new THREE.Group();
    this.piecesGroup = new THREE.Group();
    this.highlightGroup = new THREE.Group();
    this.hitTestGroup = new THREE.Group();

    this.scene.add(this.boardGroup);
    this.scene.add(this.piecesGroup);
    this.scene.add(this.highlightGroup);
    this.scene.add(this.hitTestGroup);

    // 7. Raycaster & Mouse
    this.raycaster = new THREE.Raycaster();
    this.mouse = new THREE.Vector2();

    // 8. Build Board & Collision Grid
    this.buildBoard();

    // 9. Event Listeners
    this.onWindowResize = this.onWindowResize.bind(this);
    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onPointerMove = this.onPointerMove.bind(this);

    window.addEventListener('resize', this.onWindowResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.onPointerMove);

    // 10. Start Loop
    this.animate = this.animate.bind(this);
    this.animate();
  }

  private setupLighting() {
    const hemiLight = new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.95);
    hemiLight.position.set(0, 20, 0);
    this.scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff7ed, 1.5);
    dirLight.position.set(6, 14, 7);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 28;
    const d = 7;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0004;
    this.scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight(0x06b6d4, 0.85);
    rimLight.position.set(-7, 8, -7);
    this.scene.add(rimLight);

    const fillLight = new THREE.PointLight(0xa855f7, 0.5, 20);
    fillLight.position.set(0, 5, 0);
    this.scene.add(fillLight);
  }

  public boardToWorld(row: number, col: number): THREE.Vector3 {
    // 8x8 units centered: row 0 (-3.5) to row 7 (+3.5), col 0 (-3.5) to col 7 (+3.5)
    const tileSize = 1.0;
    const x = (col - 3.5) * tileSize;
    const z = (row - 3.5) * tileSize;
    return new THREE.Vector3(x, 0.1, z);
  }

  private buildBoard() {
    const tileSize = 1.0;
    const boardSize = 8 * tileSize;

    // Outer Podium Frame
    const baseGeo = new THREE.BoxGeometry(boardSize + 1.2, 0.45, boardSize + 1.2);
    const baseMat = new THREE.MeshStandardMaterial({
      color: 0x090e18,
      roughness: 0.35,
      metalness: 0.7,
    });
    const baseMesh = new THREE.Mesh(baseGeo, baseMat);
    baseMesh.position.y = -0.225;
    baseMesh.receiveShadow = true;
    this.boardGroup.add(baseMesh);

    // Glowing Neon Edge Trim
    const trimGeo = new THREE.BoxGeometry(boardSize + 0.16, 0.06, boardSize + 0.16);
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: 0.5,
      roughness: 0.2,
      metalness: 0.8,
    });
    const trimMesh = new THREE.Mesh(trimGeo, trimMat);
    trimMesh.position.y = 0.01;
    this.boardGroup.add(trimMesh);

    // Board Square Materials
    const lightSquareMat = new THREE.MeshStandardMaterial({
      color: 0x334155, // slate-700
      roughness: 0.3,
      metalness: 0.25,
    });
    const darkSquareMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a, // slate-900 obsidian
      roughness: 0.35,
      metalness: 0.35,
    });

    const tileGeo = new THREE.BoxGeometry(tileSize * 0.98, 0.08, tileSize * 0.98);

    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const isLight = (r + c) % 2 === 0;
        const mat = isLight ? lightSquareMat : darkSquareMat;
        const tileMesh = new THREE.Mesh(tileGeo, mat);
        const pos = this.boardToWorld(r, c);
        tileMesh.position.set(pos.x, 0.04, pos.z);
        tileMesh.receiveShadow = true;
        tileMesh.userData = { row: r, col: c, type: 'tile' };
        this.boardGroup.add(tileMesh);

        this.tileMeshes.push({ mesh: tileMesh, row: r, col: c });

        // Add an invisible collision hit box over each cell for seamless raycasting
        const hitGeo = new THREE.CylinderGeometry(0.48, 0.48, 1.4, 12);
        const hitMat = new THREE.MeshBasicMaterial({ visible: false });
        const hitBox = new THREE.Mesh(hitGeo, hitMat);
        hitBox.position.set(pos.x, 0.7, pos.z);
        hitBox.userData = { row: r, col: c, type: 'hitbox' };
        this.hitTestGroup.add(hitBox);
        this.hitBoxes.push(hitBox);
      }
    }
  }

  // Procedural Piece Models
  private createPieceMesh(type: PieceType, color: PieceColor, r: number, c: number): THREE.Group {
    const group = new THREE.Group();
    group.userData = { row: r, col: c, type: 'piece', pieceType: type, pieceColor: color };

    const isWhite = color === 'w';
    const bodyMat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0xf8fafc : 0x111827,
      roughness: isWhite ? 0.22 : 0.3,
      metalness: isWhite ? 0.18 : 0.5,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: isWhite ? 0x38bdf8 : 0xf59e0b,
      roughness: 0.2,
      metalness: 0.8,
      emissive: isWhite ? 0x0284c7 : 0xd97706,
      emissiveIntensity: 0.25,
    });

    const addBase = (radius: number = 0.35, height: number = 0.12) => {
      const geo = new THREE.CylinderGeometry(radius * 0.85, radius, height, 24);
      const m = new THREE.Mesh(geo, bodyMat);
      m.position.y = height / 2;
      m.castShadow = true;
      group.add(m);

      const trimGeo = new THREE.TorusGeometry(radius * 0.88, 0.025, 8, 24);
      const trimM = new THREE.Mesh(trimGeo, trimMat);
      trimM.rotation.x = Math.PI / 2;
      trimM.position.y = height;
      group.add(trimM);
      return height;
    };

    if (type === 'p') {
      // Pawn
      const bh = addBase(0.3, 0.1);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.45, 20), bodyMat);
      stem.position.y = bh + 0.225;
      stem.castShadow = true;
      group.add(stem);

      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 20), trimMat);
      collar.position.y = bh + 0.45;
      group.add(collar);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 20, 20), bodyMat);
      head.position.y = bh + 0.6;
      head.castShadow = true;
      group.add(head);
    } else if (type === 'r') {
      // Rook
      const bh = addBase(0.34, 0.12);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.6, 20), bodyMat);
      stem.position.y = bh + 0.3;
      stem.castShadow = true;
      group.add(stem);

      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.22, 20), bodyMat);
      top.position.y = bh + 0.7;
      top.castShadow = true;
      group.add(top);

      for (let i = 0; i < 4; i++) {
        const cm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), trimMat);
        const ang = (i * Math.PI) / 2;
        cm.position.set(Math.cos(ang) * 0.22, bh + 0.85, Math.sin(ang) * 0.22);
        group.add(cm);
      }
    } else if (type === 'n') {
      // Knight (Horse)
      const bh = addBase(0.34, 0.12);
      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.25, 0.45, 20), bodyMat);
      chest.position.y = bh + 0.22;
      group.add(chest);

      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.3), bodyMat);
      neck.position.set(0, bh + 0.48, 0.05);
      neck.rotation.x = -0.25;
      neck.castShadow = true;
      group.add(neck);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.32), bodyMat);
      head.position.set(0, bh + 0.65, 0.18);
      head.castShadow = true;
      group.add(head);

      const mane = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.1), trimMat);
      mane.position.set(0, bh + 0.52, -0.1);
      group.add(mane);
    } else if (type === 'b') {
      // Bishop
      const bh = addBase(0.32, 0.12);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.24, 0.65, 20), bodyMat);
      stem.position.y = bh + 0.32;
      group.add(stem);

      const headGeo = new THREE.SphereGeometry(0.2, 20, 20);
      headGeo.scale(1, 1.45, 1);
      const head = new THREE.Mesh(headGeo, bodyMat);
      head.position.y = bh + 0.78;
      head.castShadow = true;
      group.add(head);

      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 12), trimMat);
      tip.position.y = bh + 1.08;
      group.add(tip);
    } else if (type === 'q') {
      // Queen
      const bh = addBase(0.36, 0.12);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.27, 0.8, 20), bodyMat);
      stem.position.y = bh + 0.4;
      group.add(stem);

      const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.18, 0.22, 20), bodyMat);
      crownBase.position.y = bh + 0.9;
      crownBase.castShadow = true;
      group.add(crownBase);

      for (let i = 0; i < 6; i++) {
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), trimMat);
        const ang = (i * Math.PI * 2) / 6;
        bead.position.set(Math.cos(ang) * 0.28, bh + 1.05, Math.sin(ang) * 0.28);
        group.add(bead);
      }
      const centerJewel = new THREE.Mesh(new THREE.SphereGeometry(0.07, 14, 14), trimMat);
      centerJewel.position.y = bh + 1.1;
      group.add(centerJewel);
    } else if (type === 'k') {
      // King
      const bh = addBase(0.38, 0.14);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.88, 20), bodyMat);
      stem.position.y = bh + 0.44;
      group.add(stem);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.2, 0.22, 20), bodyMat);
      cap.position.y = bh + 0.98;
      group.add(cap);

      const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), trimMat);
      crossV.position.y = bh + 1.2;
      group.add(crossV);

      const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.07), trimMat);
      crossH.position.y = bh + 1.24;
      group.add(crossH);
    }

    if (color === 'b') {
      group.rotation.y = Math.PI;
    }

    // Attach row/col to group and every child
    group.traverse(child => {
      child.userData = { row: r, col: c, isPiece: true };
    });

    return group;
  }

  // Update Board pieces from state
  public updateBoard(board: BoardState) {
    this.currentBoard = board;

    // Dispose old piece meshes
    this.pieceObjects.forEach(group => {
      this.piecesGroup.remove(group);
      group.traverse(child => {
        if ((child as THREE.Mesh).geometry) {
          (child as THREE.Mesh).geometry.dispose();
        }
      });
    });
    this.pieceObjects.clear();

    // Populate current pieces
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece) {
          const mesh = this.createPieceMesh(piece.type, piece.color, r, c);
          const worldPos = this.boardToWorld(r, c);
          mesh.position.copy(worldPos);
          this.piecesGroup.add(mesh);
          this.pieceObjects.set(`${r}_${c}`, mesh);
        }
      }
    }
  }

  // Animate moving piece
  public animateMove(fromR: number, fromC: number, toR: number, toC: number, onDone: () => void) {
    const key = `${fromR}_${fromC}`;
    const group = this.pieceObjects.get(key);
    if (!group) {
      onDone();
      return;
    }

    // Update group and children userData immediately to target
    group.userData.row = toR;
    group.userData.col = toC;
    group.traverse(child => {
      child.userData.row = toR;
      child.userData.col = toC;
    });

    const startPos = group.position.clone();
    const endPos = this.boardToWorld(toR, toC);

    this.activeAnimation = {
      group,
      startPos,
      endPos,
      startTime: performance.now(),
      duration: 360,
      onComplete: () => {
        this.activeAnimation = null;
        onDone();
      },
    };
  }

  // Render Green Legal Move Highlight Rings and Tiles with full Raycast Traversal support
  public setHighlights(selected: [number, number] | null, legalMoves: [number, number][]) {
    this.selectedSquare = selected;
    this.legalMoves = legalMoves;

    // Reset piece elevation and elevate selected piece
    this.pieceObjects.forEach((group, key) => {
      const [r, c] = key.split('_').map(Number);
      const basePos = this.boardToWorld(r, c);
      if (selected && selected[0] === r && selected[1] === c) {
        group.position.y = basePos.y + 0.28; // Elevated to clearly show it's selected
      } else {
        group.position.y = basePos.y;
      }
    });

    // Clear previous highlights
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0];
      child.traverse(c => {
        if ((c as THREE.Mesh).geometry) (c as THREE.Mesh).geometry.dispose();
      });
      this.highlightGroup.remove(child);
    }

    // 1. Highlight Selected Square
    if (selected) {
      const pos = this.boardToWorld(selected[0], selected[1]);
      const selGroup = new THREE.Group();
      selGroup.userData = { row: selected[0], col: selected[1], isHighlight: true };

      const selGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.06, 32);
      const selMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
      const selMesh = new THREE.Mesh(selGeo, selMat);
      selMesh.position.set(pos.x, 0.09, pos.z);
      selMesh.userData = { row: selected[0], col: selected[1], isHighlight: true };
      selGroup.add(selMesh);

      const ringGeo = new THREE.RingGeometry(0.44, 0.52, 32);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x06b6d4, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.rotation.x = -Math.PI / 2;
      ringMesh.position.set(pos.x, 0.12, pos.z);
      ringMesh.userData = { row: selected[0], col: selected[1], isHighlight: true };
      selGroup.add(ringMesh);

      this.highlightGroup.add(selGroup);
    }

    // 2. Highlight Legal Move Tiles & Rings (Green / Red Capture)
    for (const [r, c] of legalMoves) {
      const pos = this.boardToWorld(r, c);
      const isTargetOccupied = this.currentBoard && this.currentBoard[r][c] !== null;

      const group = new THREE.Group();
      group.userData = { row: r, col: c, isHighlight: true, isLegalMove: true };

      if (isTargetOccupied) {
        // Red / Crimson Capture Highlight on enemy piece
        const capGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.08, 32);
        const capMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.75 });
        const capMesh = new THREE.Mesh(capGeo, capMat);
        capMesh.position.set(pos.x, 0.1, pos.z);
        capMesh.userData = { row: r, col: c, isHighlight: true };
        group.add(capMesh);

        const capRingGeo = new THREE.RingGeometry(0.36, 0.5, 32);
        const capRingMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
        const capRing = new THREE.Mesh(capRingGeo, capRingMat);
        capRing.rotation.x = -Math.PI / 2;
        capRing.position.set(pos.x, 0.14, pos.z);
        capRing.userData = { row: r, col: c, isHighlight: true };
        group.add(capRing);
      } else {
        // Green Neon Legal Move Ring & Base Disc
        const discGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.07, 28);
        const discMat = new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.75 });
        const discMesh = new THREE.Mesh(discGeo, discMat);
        discMesh.position.set(pos.x, 0.1, pos.z);
        discMesh.userData = { row: r, col: c, isHighlight: true };
        group.add(discMesh);

        const ringGeo = new THREE.RingGeometry(0.24, 0.42, 28);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, side: THREE.DoubleSide, transparent: true, opacity: 0.95 });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.position.set(pos.x, 0.14, pos.z);
        ringMesh.userData = { row: r, col: c, isHighlight: true };
        group.add(ringMesh);
      }

      // Invisible generous hit volume over the green highlight ring to guarantee 100% click registration
      const hitGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.6, 16);
      const hitMat = new THREE.MeshBasicMaterial({ visible: false });
      const hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.position.set(pos.x, 0.35, pos.z);
      hitMesh.userData = { row: r, col: c, isHighlight: true };
      group.add(hitMesh);

      // Traverse children to tag all
      group.traverse(ch => {
        ch.userData = { row: r, col: c, isHighlight: true };
      });

      this.highlightGroup.add(group);
    }
  }

  // Camera presets
  public setCameraView(view: 'white' | 'black' | 'top' | 'iso') {
    if (view === 'white') {
      this.camera.position.set(0, 8.5, 8.5);
    } else if (view === 'black') {
      this.camera.position.set(0, 8.5, -8.5);
    } else if (view === 'top') {
      this.camera.position.set(0, 12.5, 0.01);
    } else if (view === 'iso') {
      this.camera.position.set(7.5, 9.5, 7.5);
    }
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  public resetCamera() {
    this.setCameraView('white');
  }

  private onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY, time: performance.now() };
  }

  private onPointerUp(e: PointerEvent) {
    if (e.button !== 0) return;
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    // If pointer was dragged more than 7px, user was orbiting camera, do not trigger move click
    if (dist > 7) return;

    this.processClick(e.clientX, e.clientY);
  }

  // Deep Raycasting with Parent Traversal
  private processClick(clientX: number, clientY: number) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);

    // Candidates in priority order:
    // 1. Highlight Group (Green rings & target capture markers)
    // 2. Piece Meshes & Groups
    // 3. Collision Hitboxes
    // 4. Board Tile Meshes
    const targetsToTest = [
      ...this.highlightGroup.children,
      ...this.piecesGroup.children,
      ...this.hitBoxes,
      ...this.tileMeshes.map(t => t.mesh),
    ];

    const intersects = this.raycaster.intersectObjects(targetsToTest, true);

    if (intersects.length > 0) {
      for (const hit of intersects) {
        let curr: THREE.Object3D | null = hit.object;
        while (curr) {
          if (curr.userData && curr.userData.row !== undefined && curr.userData.col !== undefined) {
            this.callbacks.onSquareClicked(curr.userData.row, curr.userData.col);
            return;
          }
          curr = curr.parent;
        }
      }
    }
  }

  private onPointerMove(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.mouse, this.camera);
    const targetsToTest = [
      ...this.highlightGroup.children,
      ...this.piecesGroup.children,
      ...this.tileMeshes.map(t => t.mesh),
    ];

    const intersects = this.raycaster.intersectObjects(targetsToTest, true);
    if (intersects.length > 0) {
      this.renderer.domElement.style.cursor = 'pointer';
    } else {
      this.renderer.domElement.style.cursor = 'grab';
    }
  }

  private onWindowResize() {
    if (!this.container || this.isDisposed) return;
    const width = this.container.clientWidth;
    const height = this.container.clientHeight || 1;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  private animate() {
    if (this.isDisposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    this.controls.update();

    // Pulse highlight markers
    if (this.highlightGroup.children.length > 0) {
      const pulse = 1 + Math.sin(performance.now() * 0.007) * 0.04;
      this.highlightGroup.children.forEach(child => {
        child.scale.set(pulse, 1, pulse);
      });
    }

    // Active Move Animation
    if (this.activeAnimation) {
      const now = performance.now();
      const elapsed = now - this.activeAnimation.startTime;
      const progress = Math.min(elapsed / this.activeAnimation.duration, 1.0);
      const ease = Math.sin((progress * Math.PI) / 2);

      const currentPos = new THREE.Vector3().lerpVectors(
        this.activeAnimation.startPos,
        this.activeAnimation.endPos,
        ease
      );
      // Smooth jump arc
      const arcHeight = 1.1;
      currentPos.y += Math.sin(progress * Math.PI) * arcHeight;
      this.activeAnimation.group.position.copy(currentPos);

      if (progress >= 1.0) {
        this.activeAnimation.group.position.copy(this.activeAnimation.endPos);
        const cb = this.activeAnimation.onComplete;
        this.activeAnimation = null;
        if (cb) cb();
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  public dispose() {
    this.isDisposed = true;
    cancelAnimationFrame(this.animFrameId);
    window.removeEventListener('resize', this.onWindowResize);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.controls.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement) {
      this.renderer.domElement.parentElement.removeChild(this.renderer.domElement);
    }
  }
}
