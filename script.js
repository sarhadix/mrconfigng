/**
 * Sea Battle Game Script
 *
 * This script contains all the logic for a single-player version of the Sea Battle game,
 * played against an AI opponent. The code is structured to be easily adapted for a
 * real-time multiplayer backend.
 */
document.addEventListener('DOMContentLoaded', () => {

    // --------------------------------------------------
    // --- 1. DOM & AUDIO ELEMENTS ---
    // --------------------------------------------------
    const playerGrid = document.getElementById('player-grid');
    const opponentGrid = document.getElementById('opponent-grid');
    const shipDock = document.getElementById('ship-dock');
    const rotateButton = document.getElementById('rotate-button');
    const startButton = document.getElementById('start-button');
    const turnInfo = document.getElementById('turn-info');
    const infoDisplay = document.getElementById('info');
    const tutorialModal = document.getElementById('tutorial-modal');
    const closeTutorialButton = document.getElementById('close-tutorial-button');
    const gameOverModal = document.getElementById('game-over-modal');
    const gameOverMessage = document.getElementById('game-over-message');
    const rematchButton = document.getElementById('rematch-button');
    const playerBoardContainer = document.querySelector('.player-board');
    const opponentBoardContainer = document.querySelector('.opponent-board');

    const sounds = {
        shot: document.getElementById('shot-sound'),
        hit: document.getElementById('hit-sound'),
        miss: document.getElementById('miss-sound'),
        sink: document.getElementById('sink-sound'),
        win: document.getElementById('win-sound'),
        lose: document.getElementById('lose-sound')
    };

    // --------------------------------------------------
    // --- 2. GAME CONSTANTS ---
    // --------------------------------------------------
    const gridSize = 10;
    const shipsConfig = [
        { name: 'battleship', size: 4, label: 'کشتی جنگی' },
        { name: 'cruiser', size: 3, label: 'رزم‌ناو' },
        { name: 'destroyer', size: 2, label: 'ناوشکن' },
        { name: 'submarine', size: 1, label: 'زیردریایی' },
    ];
    const shipCounts = { battleship: 1, cruiser: 2, destroyer: 3, submarine: 4 };

    // --------------------------------------------------
    // --- 3. GAME STATE ---
    // --------------------------------------------------
    let playerBoard, opponentBoard;
    let playerShips, opponentShips;
    let shipsToPlace;
    let draggedShip, draggedShipPartIndex, isHorizontal;
    let gameState; // Can be: 'placement', 'player_turn', 'opponent_turn', 'game_over'
    let aiTargetQueue = [];
    let aiShotCells;


    // --------------------------------------------------
    // --- 4. CORE INITIALIZATION ---
    // --------------------------------------------------

    /**
     * Resets the game to its initial state for a new round.
     */
    function initializeGame() {
        gameState = 'placement';

        // Create data structures for boards and ships
        playerBoard = createGameBoard();
        opponentBoard = createGameBoard();
        playerShips = createShipSet();
        opponentShips = createShipSet();

        // Create UI grids
        createGrid(playerGrid, 'p');
        createGrid(opponentGrid, 'o');

        // Reset and show placement UI
        shipsToPlace = [];
        isHorizontal = true;
        rotateButton.textContent = 'چرخش (افقی)';
        rotateButton.disabled = false;
        startButton.disabled = true;
        shipDock.style.display = 'flex';
        infoDisplay.textContent = '';
        createShipFleetForPlacement();

        // Reset modals and containers
        tutorialModal.classList.remove('hidden');
        gameOverModal.classList.add('hidden');
        document.getElementById('ship-placement-container').style.display = 'block';
        turnInfo.textContent = 'کشتی‌های خود را در صفحه بچینید.';
        updateTurnHighlight(); // Clear any previous highlights

        // Reset AI state for the new game
        aiShotCells = Array(gridSize).fill(null).map(() => Array(gridSize).fill(false));
        aiTargetQueue = [];
    }

    /**
     * Creates a 10x10 game board data structure.
     * @returns {Array<Array<Object>>} A 2D array representing the board.
     */
    function createGameBoard() {
        return Array(gridSize).fill(null).map(() => Array(gridSize).fill({ shipId: null, isHit: false }));
    }

    /**
     * Creates a complete set of ships for one player.
     * @returns {Object} An object containing all ship objects, keyed by shipId.
     */
    function createShipSet() {
        const ships = {};
        for (const type in shipCounts) {
            for (let i = 0; i < shipCounts[type]; i++) {
                const shipId = `${type}-${i}`;
                const config = shipsConfig.find(s => s.name === type);
                ships[shipId] = {
                    id: shipId,
                    size: config.size,
                    label: config.label,
                    hits: 0,
                    isSunk: false,
                    positions: []
                };
            }
        }
        return ships;
    }

    // --------------------------------------------------
    // --- 5. SHIP PLACEMENT PHASE ---
    // --------------------------------------------------

    /**
     * Populates the ship dock with draggable ship elements.
     */
    function createShipFleetForPlacement() {
        shipDock.innerHTML = '';
        const ships = createShipSet();
        shipsToPlace = Object.values(ships);
        shipsToPlace.forEach(ship => renderShipInDock(ship));
    }

    /**
     * Renders a single draggable ship in the dock.
     * @param {Object} ship - The ship object to render.
     */
    function renderShipInDock(ship) {
        const shipDiv = document.createElement('div');
        shipDiv.id = ship.id;
        shipDiv.classList.add('ship');
        shipDiv.dataset.size = ship.size;
        shipDiv.draggable = true;
        for (let i = 0; i < ship.size; i++) {
            const part = document.createElement('div');
            part.classList.add('ship-part');
            part.dataset.index = i;
            shipDiv.appendChild(part);
        }
        shipDock.appendChild(shipDiv);
    }

    /**
     * Handles placing a ship on the board and validating its position.
     * @param {Array} board - The game board data structure.
     * @param {Object} shipSet - The set of ships for the player.
     * @param {Object} ship - The specific ship being placed.
     * @param {number} row - The target row for the drop.
     * @param {number} col - The target column for the drop.
     * @param {boolean} [isAI=false] - Flag to bypass UI updates for AI placement.
     * @returns {boolean} - True if placement was successful, false otherwise.
     */
    function placeShipOnBoard(board, shipSet, ship, row, col, isAI = false) {
        const startCol = col - (isAI ? 0 : draggedShipPartIndex);
        const startRow = row;

        const coordinates = [];
        for (let i = 0; i < ship.size; i++) {
            coordinates.push({
                row: isHorizontal ? startRow : startRow + i,
                col: isHorizontal ? startCol + i : startCol
            });
        }

        if (isValidPlacement(board, coordinates)) {
            coordinates.forEach(pos => {
                board[pos.row][pos.col] = { shipId: ship.id, isHit: false };
                if (!isAI) {
                    document.getElementById(`p-${pos.row}-${pos.col}`).classList.add('ship');
                }
            });
            ship.positions = coordinates;

            if (!isAI) {
                const shipElement = document.getElementById(ship.id);
                if (shipElement) shipElement.classList.add('placed');
                checkAllShipsPlaced();
            }
            return true;
        }
        return false;
    }

    /**
     * Checks if a ship placement is valid (in-bounds, no overlap, no adjacent).
     * @param {Array} board - The game board to check against.
     * @param {Array<Object>} placement - Array of {row, col} coordinates for the ship.
     * @returns {boolean} - True if the placement is valid.
     */
    function isValidPlacement(board, placement) {
        for (const pos of placement) {
            if (pos.row < 0 || pos.row >= gridSize || pos.col < 0 || pos.col >= gridSize) return false;
            if (board[pos.row][pos.col].shipId !== null) return false;
            for (let r = -1; r <= 1; r++) {
                for (let c = -1; c <= 1; c++) {
                    const checkRow = pos.row + r;
                    const checkCol = pos.col + c;
                    if (checkRow >= 0 && checkRow < gridSize && checkCol >= 0 && checkCol < gridSize) {
                        if (board[checkRow][checkCol].shipId !== null) return false;
                    }
                }
            }
        }
        return true;
    }

    /**
     * Checks if all player ships have been placed and enables the start button.
     */
    function checkAllShipsPlaced() {
        const allPlaced = shipsToPlace.every(ship => playerShips[ship.id].positions.length > 0);
        if (allPlaced) {
            startButton.disabled = false;
            turnInfo.textContent = "آماده برای شروع نبرد!";
            rotateButton.disabled = true;
            shipDock.style.display = 'none';
        }
    }

    // --------------------------------------------------
    // --- 6. GAMEPLAY PHASE (PLAYER & AI) ---
    // --------------------------------------------------

    /**
     * Starts the main game loop after placement is complete.
     */
    function startGame() {
        if (shipsToPlace.some(s => playerShips[s.id].positions.length === 0)) return;

        placeOpponentShips();
        gameState = 'player_turn';
        turnInfo.textContent = "بازی شروع شد! نوبت شماست.";
        infoDisplay.textContent = '';
        document.getElementById('ship-placement-container').style.display = 'none';

        // BACKEND HOOK: In a real game, you would signal the server you are ready.
        // The server would then confirm when both players are ready to start.

        opponentGrid.addEventListener('click', handlePlayerShot);
        updateTurnHighlight();
    }

    /**
     * Handles a shot fired by the human player.
     * @param {Event} e - The click event.
     */
    function handlePlayerShot(e) {
        if (gameState !== 'player_turn') return;
        const cell = e.target.closest('.cell');
        if (!cell || cell.classList.contains('hit') || cell.classList.contains('miss')) return;

        const { row, col } = cell.dataset;

        // BACKEND HOOK: Instead of processing locally, send the shot to the server.
        // socket.emit('fire_shot', { row, col });
        // The server would then respond with the result (hit/miss/sunk).
        // The following logic would be in the 'shot_result' event handler from the server.

        playSound(sounds.shot);
        const target = opponentBoard[row][col];

        if (target.shipId) { // HIT
            playSound(sounds.hit);
            cell.classList.add('hit');
            target.isHit = true;
            const ship = opponentShips[target.shipId];
            ship.hits++;
            infoDisplay.textContent = "به هدف خورد! دوباره شلیک کن.";

            if (ship.hits === ship.size) { // SUNK
                ship.isSunk = true;
                infoDisplay.textContent = `شما ${ship.label} حریف را غرق کردید!`;
                playSound(sounds.sink);
                revealSunkShip(opponentShips, target.shipId, 'o');
                checkWinCondition();
            }
        } else { // MISS
            playSound(sounds.miss);
            cell.classList.add('miss');
            infoDisplay.textContent = "به آب زدی! نوبت حریف.";
            gameState = 'opponent_turn';
            updateTurnHighlight();
            setTimeout(handleOpponentTurn, 1000);
        }
    }

    /**
     * Checks if a win condition has been met and ends the game if so.
     */
    function checkWinCondition() {
        const allOpponentShipsSunk = Object.values(opponentShips).every(s => s.isSunk);
        const allPlayerShipsSunk = Object.values(playerShips).every(s => s.isSunk);

        if (allOpponentShipsSunk) {
            endGame(true); // Player wins
        } else if (allPlayerShipsSunk) {
            endGame(false); // Opponent wins
        }
    }

    /**
     * Ends the game and displays the game over modal.
     * @param {boolean} playerWon - True if the player won, false otherwise.
     */
    function endGame(playerWon) {
        gameState = 'game_over';
        opponentGrid.removeEventListener('click', handlePlayerShot);
        gameOverMessage.textContent = playerWon ? "شما برنده شدید!" : "شما شکست خوردید!";
        gameOverModal.classList.remove('hidden');
        playSound(playerWon ? sounds.win : sounds.lose);
        updateTurnHighlight();
    }

    // --------------------------------------------------
    // --- 7. AI LOGIC (Client-side Opponent) ---
    // --------------------------------------------------

    /**
     * Randomly places the AI's ships on its board.
     */
    function placeOpponentShips() {
        isHorizontal = true;
        for (const shipId in opponentShips) {
            const ship = opponentShips[shipId];
            let placed = false;
            while (!placed) {
                isHorizontal = Math.random() < 0.5;
                const row = Math.floor(Math.random() * gridSize);
                const col = Math.floor(Math.random() * gridSize);
                placed = placeShipOnBoard(opponentBoard, opponentShips, ship, row, col, true);
            }
        }
    }

    /**
     * Simulates the AI's turn using a Hunt/Target algorithm.
     * BACKEND HOOK: In a real game, this function would not exist. Instead, you would
     * have a listener for opponent moves, e.g., socket.on('opponent_shot', (data) => { ... });
     */
    function handleOpponentTurn() {
        if (gameState !== 'opponent_turn') return;
        opponentGrid.style.pointerEvents = 'none';

        let row, col;
        let shotFired = false;

        while (!shotFired) {
            if (aiTargetQueue.length > 0) { // Target Mode
                const target = aiTargetQueue.shift();
                row = target.row;
                col = target.col;
            } else { // Hunt Mode (Checkerboard pattern)
                do {
                    row = Math.floor(Math.random() * gridSize);
                    col = Math.floor(Math.random() * gridSize);
                } while ((row + col) % 2 !== 0 || aiShotCells[row][col]);
            }

            if (!aiShotCells[row][col]) {
                aiShotCells[row][col] = true;
                const targetCell = document.getElementById(`p-${row}-${col}`);
                const targetData = playerBoard[row][col];

                if (targetData.shipId) { // HIT
                    playSound(sounds.hit);
                    targetCell.classList.add('hit');
                    targetData.isHit = true;
                    const ship = playerShips[targetData.shipId];
                    ship.hits++;
                    infoDisplay.textContent = "حریف به کشتی شما زد!";

                    if (ship.hits === ship.size) { // SUNK
                        ship.isSunk = true;
                        infoDisplay.textContent = `حریف ${ship.label} شما را غرق کرد!`;
                        playSound(sounds.sink);
                        revealSunkShip(playerShips, targetData.shipId, 'p');
                        aiTargetQueue = []; // Clear queue after sinking
                        checkWinCondition();
                    } else {
                        addAdjacentTargets(row, col);
                    }

                    if (gameState !== 'game_over') {
                       setTimeout(handleOpponentTurn, 1000); // AI gets another turn
                    }
                } else { // MISS
                    playSound(sounds.miss);
                    targetCell.classList.add('miss');
                    infoDisplay.textContent = "حریف به آب زد. نوبت شماست.";
                    gameState = 'player_turn';
                    updateTurnHighlight();
                    opponentGrid.style.pointerEvents = 'auto';
                }
                shotFired = true;
            }
        }
    }

    /**
     * Adds valid adjacent cells to the AI's target queue after a hit.
     * @param {number} row - The row of the hit.
     * @param {number} col - The column of the hit.
     */
    function addAdjacentTargets(row, col) {
        const potentialTargets = [
            { row: row - 1, col }, { row: row + 1, col },
            { row, col: col - 1 }, { row, col: col + 1 },
        ];

        potentialTargets.forEach(target => {
            if (target.row >= 0 && target.row < gridSize &&
                target.col >= 0 && target.col < gridSize &&
                !aiShotCells[target.row][target.col]) {
                aiTargetQueue.unshift(target); // Add to front for priority
            }
        });
    }

    // --------------------------------------------------
    // --- 8. UI & VISUALS ---
    // --------------------------------------------------

    /**
     * Creates the cell elements for a grid.
     * @param {HTMLElement} gridContainer - The DOM element for the grid.
     * @param {string} prefix - 'p' for player, 'o' for opponent.
     */
    function createGrid(gridContainer, prefix) {
        gridContainer.innerHTML = '';
        for (let i = 0; i < gridSize; i++) {
            for (let j = 0; j < gridSize; j++) {
                const cell = document.createElement('div');
                cell.classList.add('cell');
                cell.dataset.row = i;
                cell.dataset.col = j;
                cell.id = `${prefix}-${i}-${j}`;
                gridContainer.appendChild(cell);
            }
        }
    }

    /**
     * Updates the UI to show a fully sunk ship.
     * @param {Object} shipSet - The ship set (player's or opponent's).
     * @param {string} shipId - The ID of the sunk ship.
     * @param {string} prefix - The grid prefix ('p' or 'o').
     */
    function revealSunkShip(shipSet, shipId, prefix) {
        const ship = shipSet[shipId];
        ship.positions.forEach(pos => {
            document.getElementById(`${prefix}-${pos.row}-${pos.col}`).classList.add('sunk');
        });
    }

    /**
     * Plays a sound effect.
     * @param {HTMLAudioElement} sound - The audio element to play.
     */
    function playSound(sound) {
        if (sound) {
            sound.currentTime = 0;
            sound.play().catch(e => console.error("Audio play failed:", e));
        }
    }

    /**
     * Toggles the highlight border on the active player's board.
     */
    function updateTurnHighlight() {
        playerBoardContainer.classList.remove('active-player');
        opponentBoardContainer.classList.remove('active-player');
        if (gameState === 'player_turn') {
            opponentBoardContainer.classList.add('active-player');
        } else if (gameState === 'opponent_turn') {
            playerBoardContainer.classList.add('active-player');
        }
    }

    // --------------------------------------------------
    // --- 9. EVENT LISTENERS ---
    // --------------------------------------------------

    // Ship Placement Listeners
    rotateButton.addEventListener('click', () => {
        if (gameState !== 'placement') return;
        isHorizontal = !isHorizontal;
        rotateButton.textContent = isHorizontal ? 'چرخش (افقی)' : 'چرخش (عمودی)';
    });
    shipDock.addEventListener('dragstart', (e) => {
        if (gameState !== 'placement') return;
        draggedShip = e.target.closest('.ship');
        draggedShipPartIndex = parseInt(e.target.dataset.index || 0);
    });
    playerGrid.addEventListener('dragover', (e) => {
        if (gameState === 'placement') e.preventDefault();
    });
    playerGrid.addEventListener('drop', (e) => {
        e.preventDefault();
        if (!draggedShip || gameState !== 'placement') return;
        const cell = e.target.closest('.cell');
        if (!cell) return;
        const { row, col } = cell.dataset;
        const ship = playerShips[draggedShip.id];
        placeShipOnBoard(playerBoard, playerShips, ship, parseInt(row), parseInt(col));
    });

    // Game Control Listeners
    closeTutorialButton.addEventListener('click', () => tutorialModal.classList.add('hidden'));
    startButton.addEventListener('click', startGame);
    rematchButton.addEventListener('click', initializeGame);

    // --------------------------------------------------
    // --- 10. INITIALIZE ---
    // --------------------------------------------------
    initializeGame();
});
