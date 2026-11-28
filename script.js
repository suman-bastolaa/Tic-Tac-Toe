
/* =========================================
   TIC TAC TOE — COMPLETE GAME ENGINE
========================================= */

// ELEMENTS

const cells = document.querySelectorAll(".cell");

const turnText = document.getElementById("turnText");
const turnStatus = document.getElementById("turnStatus");

const xCard = document.getElementById("xCard");
const oCard = document.getElementById("oCard");

const xScoreElement = document.getElementById("xScore");
const oScoreElement = document.getElementById("oScore");

const xName = document.getElementById("xName");
const oName = document.getElementById("oName");

const difficulty = document.getElementById("difficulty");
const difficultyWrap = document.getElementById("difficultyWrap");

const restartButton = document.getElementById("restartButton");
const resetButton = document.getElementById("resetButton");

const overlay = document.getElementById("winOverlay");
const resultIcon = document.getElementById("resultIcon");
const resultTitle = document.getElementById("resultTitle");
const resultMessage = document.getElementById("resultMessage");
const overlayPlayAgain = document.getElementById("overlayPlayAgain");

const roundsElement = document.getElementById("roundsPlayed");
const winsElement = document.getElementById("totalWins");
const drawsElement = document.getElementById("totalDraws");

const soundToggle = document.getElementById("soundToggle");
const soundIcon = document.getElementById("soundIcon");


// GAME STATE

const WINNING_COMBINATIONS = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],

    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],

    [0, 4, 8],
    [2, 4, 6]
];

let board = Array(9).fill("");

let currentPlayer = "X";
let gameActive = true;
let gameMode = "computer";

let scores = {
    X: 0,
    O: 0
};

let roundsPlayed = 0;
let totalWins = 0;
let totalDraws = 0;

let soundEnabled = true;
let audioContext = null;

let aiThinking = false;
let aiTimer = null;


// SOUND SYSTEM

function playSound(frequency = 440, duration = 0.08, type = "sine") {

    if (!soundEnabled) return;

    try {
        const AudioContext =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContext) return;

        if (!audioContext) {
            audioContext = new AudioContext();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();

        oscillator.type = type;

        oscillator.frequency.setValueAtTime(
            frequency,
            audioContext.currentTime
        );

        gain.gain.setValueAtTime(
            0.07,
            audioContext.currentTime
        );

        gain.gain.exponentialRampToValueAtTime(
            0.001,
            audioContext.currentTime + duration
        );

        oscillator.connect(gain);
        gain.connect(audioContext.destination);

        oscillator.start();
        oscillator.stop(audioContext.currentTime + duration);

    } catch (error) {
        console.warn("Sound is unavailable:", error);
    }
}


// SOUND TOGGLE

soundToggle.addEventListener("click", () => {

    soundEnabled = !soundEnabled;

    soundIcon.textContent = soundEnabled ? "♫" : "♪";

    soundToggle.setAttribute(
        "aria-label",
        soundEnabled ? "Mute sound" : "Enable sound"
    );

    if (soundEnabled) {
        playSound(600, 0.1);
    }
});


// TURN DISPLAY

function updateTurnDisplay() {

    xCard.classList.toggle(
        "active-player",
        currentPlayer === "X"
    );

    oCard.classList.toggle(
        "active-player",
        currentPlayer === "O"
    );

    turnStatus.classList.remove("thinking");

    if (gameMode === "computer" && currentPlayer === "O") {

        turnText.textContent = "COMPUTER IS THINKING";
        turnStatus.classList.add("thinking");

    } else {

        turnText.textContent =
            currentPlayer === "X"
                ? "YOUR TURN"
                : gameMode === "friend"
                    ? "PLAYER O'S TURN"
                    : "YOUR TURN";
    }
}


// SCORE DISPLAY

function updateScores() {

    xScoreElement.textContent = scores.X;
    oScoreElement.textContent = scores.O;

    roundsElement.textContent = roundsPlayed;
    winsElement.textContent = totalWins;
    drawsElement.textContent = totalDraws;
}


// CELL POSITION

function getCellPosition(index) {

    const positions = [
        "Top left",
        "Top middle",
        "Top right",
        "Middle left",
        "Center",
        "Middle right",
        "Bottom left",
        "Bottom middle",
        "Bottom right"
    ];

    return positions[index];
}


// BOARD RENDERING

function renderBoard() {

    cells.forEach((cell, index) => {

        const value = board[index];

        cell.textContent =
            value === "X" ? "×" :
            value === "O" ? "○" : "";

        cell.classList.toggle("x", value === "X");
        cell.classList.toggle("o", value === "O");

        cell.disabled =
            !gameActive ||
            value !== "" ||
            aiThinking ||
            (gameMode === "computer" && currentPlayer === "O");

        cell.setAttribute(
            "aria-label",
            `${getCellPosition(index)}, ${value || "empty"}`
        );
    });
}


// WIN CHECKING

function getWinner(gameBoard) {

    for (const combination of WINNING_COMBINATIONS) {

        const [a, b, c] = combination;

        if (
            gameBoard[a] &&
            gameBoard[a] === gameBoard[b] &&
            gameBoard[a] === gameBoard[c]
        ) {
            return {
                winner: gameBoard[a],
                combination
            };
        }
    }

    return null;
}


// PLAYER MOVE

function handleCellClick(event) {

    const index = Number(event.currentTarget.dataset.index);

    if (
        !gameActive ||
        aiThinking ||
        board[index] !== "" ||
        (gameMode === "computer" && currentPlayer === "O")
    ) {
        return;
    }

    makeMove(index, currentPlayer);
}


// MAKE MOVE

function makeMove(index, player) {

    if (!gameActive || board[index] !== "") return;

    board[index] = player;

    playSound(
        player === "X" ? 520 : 390,
        0.09
    );

    renderBoard();

    const result = getWinner(board);

    if (result) {
        finishGame(result.winner, result.combination);
        return;
    }

    if (board.every(cell => cell !== "")) {
        finishGame("draw");
        return;
    }

    currentPlayer = player === "X" ? "O" : "X";

    updateTurnDisplay();
    renderBoard();

    // COMPUTER TURN

    if (gameMode === "computer" && currentPlayer === "O") {

        aiThinking = true;
        renderBoard();

        aiTimer = window.setTimeout(() => {

            if (
                !gameActive ||
                gameMode !== "computer" ||
                currentPlayer !== "O"
            ) {
                return;
            }

            aiThinking = false;

            const computerMove = getComputerMove();

            if (computerMove !== -1) {
                makeMove(computerMove, "O");
            }

        }, 550);
    }
}


// COMPUTER INTELLIGENCE

function getComputerMove() {

    const availableMoves = board
        .map((value, index) => value === "" ? index : -1)
        .filter(index => index !== -1);

    if (availableMoves.length === 0) return -1;

    const level = difficulty.value;

    // EASY: RANDOM MOVE

    if (level === "easy") {
        return randomMove(availableMoves);
    }

    // MEDIUM: WIN, BLOCK AND STRATEGY

    if (level === "medium") {

        const winningMove = findImmediateMove("O");

        if (winningMove !== -1) return winningMove;

        const blockingMove = findImmediateMove("X");

        if (blockingMove !== -1) return blockingMove;

        if (Math.random() < 0.65) {

            const strategicMove = findStrategicMove();

            if (strategicMove !== -1) {
                return strategicMove;
            }
        }

        return randomMove(availableMoves);
    }

    // IMPOSSIBLE: MINIMAX

    return getBestMove();
}


// RANDOM MOVE

function randomMove(moves) {

    return moves[Math.floor(Math.random() * moves.length)];
}


// FIND WINNING OR BLOCKING MOVE

function findImmediateMove(player) {

    for (let i = 0; i < 9; i++) {

        if (board[i] !== "") continue;

        board[i] = player;

        const won = getWinner(board);

        board[i] = "";

        if (won) return i;
    }

    return -1;
}


// MEDIUM DIFFICULTY STRATEGY

function findStrategicMove() {

    const preferredMoves = [
        4,
        0, 2, 6, 8,
        1, 3, 5, 7
    ];

    for (const move of preferredMoves) {

        if (board[move] === "") {
            return move;
        }
    }

    return -1;
}


// MINIMAX ALGORITHM

function minimax(gameBoard, depth, isMaximizing) {

    const result = getWinner(gameBoard);

    if (result) {

        if (result.winner === "O") return 10 - depth;
        if (result.winner === "X") return depth - 10;
    }

    if (gameBoard.every(cell => cell !== "")) {
        return 0;
    }

    if (isMaximizing) {

        let bestScore = -Infinity;

        for (let i = 0; i < 9; i++) {

            if (gameBoard[i] !== "") continue;

            gameBoard[i] = "O";

            const score = minimax(
                gameBoard,
                depth + 1,
                false
            );

            gameBoard[i] = "";

            bestScore = Math.max(bestScore, score);
        }

        return bestScore;

    } else {

        let bestScore = Infinity;

        for (let i = 0; i < 9; i++) {

            if (gameBoard[i] !== "") continue;

            gameBoard[i] = "X";

            const score = minimax(
                gameBoard,
                depth + 1,
                true
            );

            gameBoard[i] = "";

            bestScore = Math.min(bestScore, score);
        }

        return bestScore;
    }
}


// FIND BEST COMPUTER MOVE

function getBestMove() {

    let bestScore = -Infinity;
    let bestMoves = [];

    for (let i = 0; i < 9; i++) {

        if (board[i] !== "") continue;

        board[i] = "O";

        const score = minimax(board, 0, false);

        board[i] = "";

        if (score > bestScore) {

            bestScore = score;
            bestMoves = [i];

        } else if (score === bestScore) {

            bestMoves.push(i);
        }
    }

    return randomMove(bestMoves);
}


// FINISH GAME

function finishGame(result, winningCombination = []) {

    clearTimeout(aiTimer);
    aiTimer = null;

    gameActive = false;
    aiThinking = false;

    roundsPlayed++;

    if (result === "draw") {

        totalDraws++;

        resultIcon.textContent = "🤝";
        resultTitle.textContent = "IT'S A DRAW!";
        resultMessage.textContent = "A close match. Try again!";

        turnText.textContent = "ROUND DRAWN";

        playSound(300, 0.2, "triangle");

    } else {

        scores[result]++;

        totalWins++;

        winningCombination.forEach(index => {

            cells[index].classList.add("winning");
        });

        const playerWon =
            gameMode === "friend" ||
            result === "X";

        if (playerWon) {

            resultIcon.textContent = "🏆";

            resultTitle.textContent =
                gameMode === "computer"
                    ? "YOU WIN!"
                    : `${result} WINS!`;

            resultMessage.textContent =
                gameMode === "computer"
                    ? "Brilliant move. You got this one!"
                    : `Player ${result} takes the round!`;

            turnText.textContent = "VICTORY";

            playSound(650, 0.16);

            window.setTimeout(() => {
                playSound(850, 0.2);
            }, 130);

        } else {

            resultIcon.textContent = "🤖";
            resultTitle.textContent = "COMPUTER WINS!";
            resultMessage.textContent =
                "The computer got this one. Rematch?";

            turnText.textContent = "ROUND OVER";

            playSound(220, 0.25, "triangle");
        }
    }

    updateScores();
    renderBoard();

    window.setTimeout(() => {

        overlay.classList.add("show");

    }, 450);
}


// RESTART ROUND

function restartRound() {

    clearTimeout(aiTimer);
    aiTimer = null;

    board = Array(9).fill("");

    currentPlayer = "X";

    gameActive = true;
    aiThinking = false;

    overlay.classList.remove("show");

    cells.forEach(cell => {

        cell.classList.remove("winning");
    });

    updateTurnDisplay();
    renderBoard();
}


// RESET SCORES

function resetScores() {

    scores = {
        X: 0,
        O: 0
    };

    roundsPlayed = 0;
    totalWins = 0;
    totalDraws = 0;

    updateScores();

    restartRound();

    playSound(440, 0.1);
}


// GAME MODE SWITCHING

function changeMode(mode) {

    if (gameMode === mode) return;

    gameMode = mode;

    document.querySelectorAll(".mode-button").forEach(button => {

        button.classList.toggle(
            "active",
            button.dataset.mode === mode
        );
    });

    if (mode === "computer") {

        xName.textContent = "YOU";
        oName.textContent = "CPU";

        difficultyWrap.style.display = "flex";

    } else {

        xName.textContent = "PLAYER 1";
        oName.textContent = "PLAYER 2";

        difficultyWrap.style.display = "none";
    }

    restartRound();
}


// EVENT LISTENERS

cells.forEach(cell => {

    cell.addEventListener("click", handleCellClick);
});

restartButton.addEventListener("click", restartRound);

resetButton.addEventListener("click", resetScores);

overlayPlayAgain.addEventListener("click", restartRound);

document.querySelectorAll(".mode-button").forEach(button => {

    button.addEventListener("click", () => {

        changeMode(button.dataset.mode);
    });
});


// INITIALIZE GAME

updateScores();
updateTurnDisplay();
renderBoard();
