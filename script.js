// Quantum Chess - Main Script

const PIECE_UNICODE = {
    white: { king: '♔', queen: '♕', rook: '♖', bishop: '♗', knight: '♘', pawn: '♙' },
    black: { king: '♚', queen: '♛', rook: '♜', bishop: '♝', knight: '♞', pawn: '♟' }
};

// Initial Board State
const INITIAL_BOARD = [
    ['black-rook', 'black-knight', 'black-bishop', 'black-queen', 'black-king', 'black-bishop', 'black-knight', 'black-rook'],
    ['black-pawn', 'black-pawn', 'black-pawn', 'black-pawn', 'black-pawn', 'black-pawn', 'black-pawn', 'black-pawn'],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ['white-pawn', 'white-pawn', 'white-pawn', 'white-pawn', 'white-pawn', 'white-pawn', 'white-pawn', 'white-pawn'],
    ['white-rook', 'white-knight', 'white-bishop', 'white-queen', 'white-king', 'white-bishop', 'white-knight', 'white-rook']
];

class QuantumChess {
    constructor() {
        this.board = Array(8).fill(null).map(() => Array(8).fill(null));
        this.currentPlayer = 'white';
        this.difficulty = 'easy';
        this.gameMode = 'pvp';
        this.selectedSquare = null;
        this.validMoves = [];
        this.superpositionStates = []; // Tracks pieces in superposition
        this.entangledPairs = []; // Tracks pairs of linked pieces

        this.boardElement = document.getElementById('chessboard');
        this.statusElement = document.getElementById('game-status');
        this.logElement = document.getElementById('log-list');
        this.canvas = document.getElementById('particles-canvas');
        this.ctx = this.canvas.getContext('2d');
        
        this.init();
    }

    init() {
        this.resizeCanvas();
        window.addEventListener('resize', () => this.resizeCanvas());
        
        // Setup UI Listeners
        document.getElementById('reset-btn').addEventListener('click', () => this.resetGame());
        document.getElementById('modal-reset-btn').addEventListener('click', () => {
            document.getElementById('game-over-modal').classList.add('hidden');
            this.resetGame();
        });
        document.getElementById('difficulty-select').addEventListener('change', (e) => {
            this.difficulty = e.target.value;
            this.log(`Difficulty changed to ${this.difficulty.toUpperCase()}.`);
        });
        document.getElementById('mode-select').addEventListener('change', (e) => {
            this.gameMode = e.target.value;
            this.log(`Game Mode changed to ${this.gameMode.toUpperCase()}.`);
            if (this.gameMode === 'ai' && this.currentPlayer === 'black') {
                setTimeout(() => this.makeAIMove(), 500);
            }
        });

        this.resetGame();
        this.startLoop();
    }

    resizeCanvas() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    resetGame() {
        // Build actual piece objects from initial state
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const initVal = INITIAL_BOARD[r][c];
                if (initVal) {
                    const [color, type] = initVal.split('-');
                    // Give unique IDs to pieces to track entanglement
                    this.board[r][c] = { 
                        id: `${color}-${type}-${r}-${c}`, 
                        color, 
                        type, 
                        ghosts: null // If in superposition, contains [{r,c}, {r,c}]
                    };
                } else {
                    this.board[r][c] = null;
                }
            }
        }
        
        this.currentPlayer = 'white';
        this.selectedSquare = null;
        this.validMoves = [];
        this.superpositionStates = [];
        
        // Setup initial entanglement based on starting positions
        this.setupInitialEntanglement();
        
        this.logElement.innerHTML = '';
        this.log("Simulation Initialized.");
        this.updateBoardUI();
        this.updateStatusUI();
    }
    
    setupInitialEntanglement() {
        this.entangledPairs = [];
        // Entangle Knights
        this.entanglePieces('white-knight-7-1', 'white-knight-7-6');
        this.entanglePieces('black-knight-0-1', 'black-knight-0-6');
        
        // Entangle Rooks
        this.entanglePieces('white-rook-7-0', 'white-rook-7-7');
        this.entanglePieces('black-rook-0-0', 'black-rook-0-7');
        
        // Entangle Bishops
        this.entanglePieces('white-bishop-7-2', 'white-bishop-7-5');
        this.entanglePieces('black-bishop-0-2', 'black-bishop-0-5');
        
        this.updateEntanglementUI();
    }
    
    entanglePieces(id1, id2) {
        this.entangledPairs.push([id1, id2]);
    }

    // --- GAME LOGIC ---

    getPieceAt(r, c) {
        if (r < 0 || r > 7 || c < 0 || c > 7) return null;
        
        // Check main board
        const piece = this.board[r][c];
        if (piece) return piece;
        
        // Check if there is a ghost piece here
        for (let state of this.superpositionStates) {
            if ((state.r1 === r && state.c1 === c) || (state.r2 === r && state.c2 === c)) {
                return { ...state.piece, isGhost: true, stateRef: state };
            }
        }
        
        return null;
    }

    handleSquareClick(r, c) {
        const piece = this.getPieceAt(r, c);
        
        // If clicking a ghost or a square containing a ghost's origin/destination, observe it
        if (piece && piece.isGhost) {
            this.observeSuperposition(piece.stateRef, r, c);
            return;
        }

        // If a piece is already selected, try to move
        if (this.selectedSquare) {
            const isValidMove = this.validMoves.some(m => m.r === r && m.c === c);
            if (isValidMove) {
                this.executeMove(this.selectedSquare.r, this.selectedSquare.c, r, c);
            } else if (piece && piece.color === this.currentPlayer) {
                // Select another own piece
                this.selectedSquare = { r, c };
                this.calculateValidMoves(r, c);
            } else {
                // Deselect
                this.selectedSquare = null;
                this.validMoves = [];
            }
        } else {
            // Select piece
            if (piece && piece.color === this.currentPlayer) {
                this.selectedSquare = { r, c };
                this.calculateValidMoves(r, c);
            }
        }
        
        this.updateBoardUI();
    }

    calculateValidMoves(r, c) {
        this.validMoves = [];
        const piece = this.board[r][c];
        if (!piece) return;

        // Basic move generation (without superposition logic for now)
        // We will implement simple standard moves.
        const addMoveIfValid = (nr, nc, captureOnly = false, emptyOnly = false) => {
            if (nr < 0 || nr > 7 || nc < 0 || nc > 7) return false;
            const targetPiece = this.getPieceAt(nr, nc);
            
            if (targetPiece) {
                if (emptyOnly) return false;
                if (targetPiece.color !== piece.color) {
                    this.validMoves.push({ r: nr, c: nc, isCapture: true, targetPiece });
                }
                return false; // Block sliding further
            } else {
                if (captureOnly) return false;
                this.validMoves.push({ r: nr, c: nc, isCapture: false });
                return true; // Can slide further
            }
        };

        const dir = piece.color === 'white' ? -1 : 1;
        const startRow = piece.color === 'white' ? 6 : 1;

        switch (piece.type) {
            case 'pawn':
                if (addMoveIfValid(r + dir, c, false, true)) {
                    if (r === startRow) addMoveIfValid(r + dir * 2, c, false, true);
                }
                addMoveIfValid(r + dir, c - 1, true, false);
                addMoveIfValid(r + dir, c + 1, true, false);
                break;
            case 'knight':
                const knightMoves = [
                    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
                    [1, -2], [1, 2], [2, -1], [2, 1]
                ];
                knightMoves.forEach(([dr, dc]) => addMoveIfValid(r + dr, c + dc));
                break;
            case 'rook':
                this.slide(r, c, 1, 0, addMoveIfValid);
                this.slide(r, c, -1, 0, addMoveIfValid);
                this.slide(r, c, 0, 1, addMoveIfValid);
                this.slide(r, c, 0, -1, addMoveIfValid);
                break;
            case 'bishop':
                this.slide(r, c, 1, 1, addMoveIfValid);
                this.slide(r, c, -1, -1, addMoveIfValid);
                this.slide(r, c, 1, -1, addMoveIfValid);
                this.slide(r, c, -1, 1, addMoveIfValid);
                break;
            case 'queen':
                this.slide(r, c, 1, 0, addMoveIfValid);
                this.slide(r, c, -1, 0, addMoveIfValid);
                this.slide(r, c, 0, 1, addMoveIfValid);
                this.slide(r, c, 0, -1, addMoveIfValid);
                this.slide(r, c, 1, 1, addMoveIfValid);
                this.slide(r, c, -1, -1, addMoveIfValid);
                this.slide(r, c, 1, -1, addMoveIfValid);
                this.slide(r, c, -1, 1, addMoveIfValid);
                break;
            case 'king':
                const kingMoves = [
                    [-1, -1], [-1, 0], [-1, 1],
                    [0, -1],           [0, 1],
                    [1, -1],  [1, 0],  [1, 1]
                ];
                kingMoves.forEach(([dr, dc]) => addMoveIfValid(r + dr, c + dc));
                break;
        }
    }

    slide(r, c, dr, dc, addMoveFn) {
        let nr = r + dr, nc = c + dc;
        while (addMoveFn(nr, nc)) {
            nr += dr;
            nc += dc;
        }
    }

    executeMove(fr, fc, tr, tc) {
        const piece = this.board[fr][fc];
        const moveDetails = this.validMoves.find(m => m.r === tr && m.c === tc);
        
        // Check if there's a real piece at destination (capture)
        if (moveDetails && moveDetails.isCapture && !moveDetails.targetPiece.isGhost) {
            if (moveDetails.targetPiece.type === 'king') {
                this.endGame(this.currentPlayer);
                return;
            }
        }
        
        // If target square contains a ghost piece, interacting with it forces observation!
        if (moveDetails && moveDetails.targetPiece && moveDetails.targetPiece.isGhost) {
            this.log(`Attack observation on ghost piece!`);
            this.observeSuperposition(moveDetails.targetPiece.stateRef, tr, tc, true); // Force deterministic collapse for attack
            // After collapse, the square might be full or empty. 
            // We should re-evaluate the board state. For simplicity, just cancel this moving action and force them to redo after collapse.
            this.selectedSquare = null;
            this.validMoves = [];
            this.updateBoardUI();
            
            if (this.gameMode === 'ai' && this.currentPlayer === 'black') {
                setTimeout(() => this.makeAIMove(), 1000);
            }
            return;
        }

        // Apply Quantum Superposition
        // Instead of moving directly, the piece goes into superposition
        this.board[fr][fc] = null; // Remove solid piece
        
        const state = {
            id: `sp-${Date.now()}`,
            piece: piece,
            r1: fr, c1: fc, // Origin
            r2: tr, c2: tc, // Destination
            startTime: Date.now(),
            duration: 0 // 0 seconds per user request
        };
        this.superpositionStates.push(state);
        
        this.log(`${piece.color} ${piece.type} moved into superposition.`);

        // End turn
        this.currentPlayer = this.currentPlayer === 'white' ? 'black' : 'white';
        this.selectedSquare = null;
        this.validMoves = [];
        this.updateBoardUI();
        this.updateStatusUI();
        
        if (this.gameMode === 'ai' && this.currentPlayer === 'black') {
            setTimeout(() => this.makeAIMove(), 1000);
        }
    }
    
    makeAIMove() {
        // Only proceed if it is actually black's turn
        if (this.currentPlayer !== 'black') return;
        
        const possibleMoves = [];
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const piece = this.board[r][c];
                if (piece && piece.color === 'black') {
                    // Make sure piece is not currently actively in superposition
                    if (!this.superpositionStates.some(s => s.piece.id === piece.id)) {
                        this.selectedSquare = { r, c };
                        this.calculateValidMoves(r, c);
                        
                        this.validMoves.forEach(m => {
                            possibleMoves.push({
                                fr: r, fc: c, tr: m.r, tc: m.c, isCapture: m.isCapture
                            });
                        });
                    }
                }
            }
        }
        
        this.selectedSquare = null;
        this.validMoves = [];
        
        if (possibleMoves.length > 0) {
            const captures = possibleMoves.filter(m => m.isCapture);
            const move = captures.length > 0 && Math.random() > 0.3 
                         ? captures[Math.floor(Math.random() * captures.length)] 
                         : possibleMoves[Math.floor(Math.random() * possibleMoves.length)];
            
            this.selectedSquare = { r: move.fr, c: move.fc };
            this.calculateValidMoves(move.fr, move.fc);
            this.executeMove(move.fr, move.fc, move.tr, move.tc);
        }
    }
    
    // --- QUANTUM MECHANICS ---
    
    observeSuperposition(state, clickedR, clickedC, forceAttack = false) {
        if (!state) return;
        
        // Remove from pending states
        this.superpositionStates = this.superpositionStates.filter(s => s.id !== state.id);
        
        let collapsedToDestination = false;
        
        if (forceAttack) {
             // If attacked, 50% chance to dodge by returning to its origin square.
             collapsedToDestination = Math.random() > 0.5;
        } else {
            // Normal timer collapse: Always successfully complete the move to the destination square.
            collapsedToDestination = true;
        }
        
        const finalR = collapsedToDestination ? state.r2 : state.r1;
        const finalC = collapsedToDestination ? state.c2 : state.c1;
        
        // Check if capturing something
        const targetSquareContents = this.board[finalR][finalC];
        if (targetSquareContents && targetSquareContents.color !== state.piece.color) {
             this.log(`${state.piece.color} ${state.piece.type} materialized and captured ${targetSquareContents.type}!`);
             if (targetSquareContents.type === 'king') {
                 this.endGame(state.piece.color);
             }
        }
        
        // Materialize
        this.board[finalR][finalC] = state.piece;
        
        this.log(`${state.piece.color} ${state.piece.type} collapsed at [${finalR}, ${finalC}].`);
        
        // Handle Entanglement Inverse Collapse
        this.handleEntanglementCollapse(state.piece.id, collapsedToDestination);
        
        this.updateBoardUI();
    }
    
    handleEntanglementCollapse(collapsedPieceId, collapsedToDestination) {
        // Find if this piece is part of an entangled pair
        const pair = this.entangledPairs.find(p => p[0] === collapsedPieceId || p[1] === collapsedPieceId);
        if (!pair) return;
        
        const partnerId = pair[0] === collapsedPieceId ? pair[1] : pair[0];
        
        // Find partner's current position (if solid)
        let ptrR = -1, ptrC = -1;
        for (let r = 0; r < 8; r++) {
            for (let c=0; c < 8; c++) {
                if (this.board[r][c] && this.board[r][c].id === partnerId) {
                    ptrR = r; ptrC = c;
                }
            }
        }
        
        // Check if partner is currently in superposition
        const partnerStateIndex = this.superpositionStates.findIndex(s => s.piece.id === partnerId);
        
        if (partnerStateIndex !== -1) {
            const partnerState = this.superpositionStates[partnerStateIndex];
            this.superpositionStates.splice(partnerStateIndex, 1); // remove
            
            // Inverse correlation: if first piece went to destination, partner forced to origin
            const partnerToDestination = !collapsedToDestination;
            
            const pFinalR = partnerToDestination ? partnerState.r2 : partnerState.r1;
            const pFinalC = partnerToDestination ? partnerState.c2 : partnerState.c1;
             
             const targetSquareContents = this.board[pFinalR][pFinalC];
             if (targetSquareContents && targetSquareContents.color !== partnerState.piece.color) {
                 if (targetSquareContents.type === 'king') this.endGame(partnerState.piece.color);
             }
             
            this.board[pFinalR][pFinalC] = partnerState.piece;
            this.log(`Entangled partner ${partnerState.piece.color} ${partnerState.piece.type} forcibly collapsed due to correlation!`);
        }
    }

    checkTimers() {
        const now = Date.now();
        const toCollapse = [];
        
        // Update timer UI if there is exactly 1 state, else hide
        const timerUI = document.getElementById('active-timer');
        if (this.superpositionStates.length > 0 && this.difficulty === 'easy') {
            const oldestState = this.superpositionStates[0];
            const remaining = Math.max(0, oldestState.startTime + oldestState.duration - now);
            timerUI.textContent = (remaining / 1000).toFixed(1) + 's';
            timerUI.classList.remove('hidden');
            if (remaining < 2000) timerUI.classList.add('warning');
            else timerUI.classList.remove('warning');
        } else {
            timerUI.classList.add('hidden');
        }
        
        for (let state of this.superpositionStates) {
            if (now >= state.startTime + state.duration) {
                toCollapse.push(state);
            }
        }
        
        toCollapse.forEach(state => {
            this.log(`Decoherence timer triggered for ${state.piece.color} ${state.piece.type}.`);
            // Provide a neutral click coordinate to trigger standard collapse logic
            this.observeSuperposition(state, -1, -1);
        });
    }

    // --- UI & RENDERING ---

    log(msg) {
        const li = document.createElement('li');
        li.textContent = `> ${msg}`;
        if (msg.includes('collapse')) li.classList.add('collapse-log');
        this.logElement.prepend(li); // Add to top
    }

    endGame(winnerColor) {
        document.getElementById('winner-text').innerHTML = `
            <span style="color: ${winnerColor === 'white' ? 'var(--neon-cyan)' : 'var(--neon-pink)'}; font-size: 2.5rem;">
                ${winnerColor.toUpperCase()} WINS!
            </span>
            <br>
            <span style="font-size: 1rem; color: #fff;">SIMULATION OVER</span>
        `;
        document.getElementById('game-over-modal').classList.remove('hidden');
        this.superpositionStates = [];
    }

    updateStatusUI() {
        this.statusElement.textContent = `${this.currentPlayer.toUpperCase()} TO MOVE`;
        this.statusElement.style.borderColor = this.currentPlayer === 'white' ? 'var(--neon-cyan)' : 'var(--neon-pink)';
    }

    updateEntanglementUI() {
        const list = document.getElementById('entanglement-list');
        list.innerHTML = '';
        if (this.difficulty === 'hard') {
            list.innerHTML = '<div class="entanglement-item" style="filter: blur(2px);">ENCRYPTED</div>';
            return;
        }
        
        this.entangledPairs.forEach((pair, idx) => {
            const div = document.createElement('div');
            div.className = 'entanglement-item';
            div.innerHTML = `<span>LINK ${idx+1}</span> <span>${pair[0].split('-').slice(0,2).join(' ')} ↔ ${pair[1].split('-').slice(0,2).join(' ')}</span>`;
            list.appendChild(div);
        });
    }

    updateBoardUI() {
        this.boardElement.innerHTML = '';
        
        // Render base grid
        for (let r = 0; r < 8; r++) {
            for (let c = 0; c < 8; c++) {
                const sq = document.createElement('div');
                sq.className = `square ${(r + c) % 2 === 0 ? 'light' : 'dark'}`;
                
                // Highlights
                if (this.selectedSquare && this.selectedSquare.r === r && this.selectedSquare.c === c) {
                    sq.classList.add('selected');
                }
                if (this.validMoves.some(m => m.r === r && m.c === c)) {
                    sq.classList.add('valid-move');
                }
                
                // Solid Pieces
                const piece = this.board[r][c];
                if (piece) {
                    const pDiv = document.createElement('div');
                    pDiv.className = `piece ${piece.color}`;
                    pDiv.textContent = PIECE_UNICODE[piece.color][piece.type];
                    sq.appendChild(pDiv);
                }
                
                sq.addEventListener('click', () => this.handleSquareClick(r, c));
                this.boardElement.appendChild(sq);
            }
        }
        
        // Render Ghosts over the board
        this.superpositionStates.forEach(state => {
            const drawGhost = (r, c) => {
                const index = r * 8 + c;
                const sq = this.boardElement.children[index];
                
                const ghostDiv = document.createElement('div');
                ghostDiv.className = `piece ghost ${state.piece.color}`;
                ghostDiv.textContent = PIECE_UNICODE[state.piece.color][state.piece.type];
                
                // Append instead of replace so we can see multiple ghosts if passing through? Yes.
                sq.appendChild(ghostDiv);
            };
            
            drawGhost(state.r1, state.c1);
            drawGhost(state.r2, state.c2);
        });
        
        this.updateEntanglementUI();
    }

    // --- CANVAS PARTICLES ---
    
    startLoop() {
        // Minimal particle background for Cyberpunk feel
        const drawParticles = () => {
            this.ctx.fillStyle = 'rgba(5, 5, 8, 0.2)';
            this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
            
            // Random sparks
            if (Math.random() > 0.9) {
                const x = Math.random() * this.canvas.width;
                const y = Math.random() * this.canvas.height;
                const color = Math.random() > 0.5 ? '#00f3ff' : '#ff0055';
                
                this.ctx.beginPath();
                this.ctx.arc(x, y, Math.random() * 2, 0, Math.PI * 2);
                this.ctx.fillStyle = color;
                this.ctx.fill();
            }
            
            this.checkTimers();
            requestAnimationFrame(drawParticles);
        };
        drawParticles();
    }
}

// Start Game
window.onload = () => {
    new QuantumChess();
};
