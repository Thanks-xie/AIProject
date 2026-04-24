const EMPTY = 0;
const BLACK = 1;
const WHITE = 2;
const DEFAULT_SIZE = 19;
const KOMI = 5.5;

const boardEl = document.getElementById("board");
const turnTextEl = document.getElementById("turnText");
const statusBadgeEl = document.getElementById("statusBadge");
const blackCountEl = document.getElementById("blackCount");
const whiteCountEl = document.getElementById("whiteCount");
const moveCountEl = document.getElementById("moveCount");
const blackWinrateEl = document.getElementById("blackWinrate");
const whiteWinrateEl = document.getElementById("whiteWinrate");
const blackWinrateBarEl = document.getElementById("blackWinrateBar");
const whiteWinrateBarEl = document.getElementById("whiteWinrateBar");
const moveHistoryEl = document.getElementById("moveHistory");
const resultSummaryEl = document.getElementById("resultSummary");
const finalBoardEl = document.getElementById("finalBoard");
const piecesLayerEl = document.getElementById("piecesLayer");
const rulesBtn = document.getElementById("rulesBtn");
const rulesModal = document.getElementById("rulesModal");
const closeRulesBtn = document.getElementById("closeRulesBtn");
const rulesBackdrop = document.getElementById("rulesBackdrop");
const restartBtn = document.getElementById("restartBtn");
const passBtn = document.getElementById("passBtn");
const undoBtn = document.getElementById("undoBtn");
const replayPrevBtn = document.getElementById("replayPrevBtn");
const replayNextBtn = document.getElementById("replayNextBtn");
const replayLiveBtn = document.getElementById("replayLiveBtn");
const exportSgfBtn = document.getElementById("exportSgfBtn");
const sizeButtons = Array.from(document.querySelectorAll(".size-btn"));

let state = createInitialState(DEFAULT_SIZE);
let cells = [];

function createInitialState(size) {
  const board = Array.from({ length: size }, () => Array(size).fill(EMPTY));
  const snapshot = serializeBoard(board);
  return {
    size,
    board,
    turn: BLACK,
    moveNumber: 0,
    history: [],
    captures: { black: 0, white: 0 },
    consecutivePasses: 0,
    finished: false,
    winner: null,
    winMargin: 0,
    positionHistory: new Set([snapshot]),
    snapshots: [
      {
        board: cloneBoard(board),
        turn: BLACK,
        moveNumber: 0,
        captures: { black: 0, white: 0 },
        consecutivePasses: 0,
        finished: false,
        winner: null,
        winMargin: 0,
        label: "开局"
      }
    ],
    replayIndex: 0
  };
}

function initBoard() {
  boardEl.innerHTML = "";
  piecesLayerEl.innerHTML = "";
  cells = [];
  boardEl.style.setProperty("--grid-size", String(state.size));
  boardEl.style.setProperty("--cell-size", `calc(var(--board-size) / ${state.size})`);
  document.documentElement.style.setProperty("--grid-size", String(state.size));
  document.documentElement.style.setProperty("--cell-size", `calc(var(--board-size) / ${state.size})`);
  document.documentElement.style.setProperty("--mini-grid-size", String(state.size));

  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      const cell = document.createElement("button");
      cell.className = "cell";
      cell.type = "button";
      cell.dataset.x = String(x);
      cell.dataset.y = String(y);

      if (y === 0) cell.classList.add("edge-top");
      if (y === state.size - 1) cell.classList.add("edge-bottom");
      if (x === 0) cell.classList.add("edge-left");
      if (x === state.size - 1) cell.classList.add("edge-right");

      if (getStarPoints(state.size).has(`${x},${y}`)) {
        const star = document.createElement("span");
        star.className = "star-point";
        cell.appendChild(star);
      }

      cell.addEventListener("click", onCellClick);
      cells.push(cell);
      boardEl.appendChild(cell);
    }
  }

  render();
}

function onCellClick(event) {
  if (state.finished || isReplayMode()) return;
  const target = event.currentTarget;
  const x = Number(target.dataset.x);
  const y = Number(target.dataset.y);
  playMove(x, y);
}

function cloneBoard(board) {
  return board.map((row) => [...row]);
}

function serializeBoard(board) {
  return board.map((row) => row.join("")).join("|");
}

function getNeighbors(x, y) {
  return [
    [x + 1, y],
    [x - 1, y],
    [x, y + 1],
    [x, y - 1]
  ].filter(([nx, ny]) => nx >= 0 && nx < state.size && ny >= 0 && ny < state.size);
}

function getStarPoints(size) {
  if (size === 9) return new Set(["2,2", "4,2", "6,2", "2,4", "4,4", "6,4", "2,6", "4,6", "6,6"]);
  if (size === 13) return new Set(["3,3", "6,3", "9,3", "3,6", "6,6", "9,6", "3,9", "6,9", "9,9"]);
  return new Set(["3,3", "9,3", "15,3", "3,9", "9,9", "15,9", "3,15", "9,15", "15,15"]);
}

function getViewSnapshot() {
  return state.snapshots[state.replayIndex];
}

function getViewBoard() {
  return getViewSnapshot().board;
}

function isReplayMode() {
  return state.replayIndex !== state.snapshots.length - 1;
}

function snapshotCurrentState(label) {
  return {
    board: cloneBoard(state.board),
    turn: state.turn,
    moveNumber: state.moveNumber,
    captures: { ...state.captures },
    consecutivePasses: state.consecutivePasses,
    finished: state.finished,
    winner: state.winner,
    winMargin: state.winMargin,
    label
  };
}

function pushSnapshot(label) {
  state.snapshots.push(snapshotCurrentState(label));
  state.replayIndex = state.snapshots.length - 1;
}

function getGroup(board, x, y) {
  const color = board[y][x];
  if (color === EMPTY) return { stones: [], liberties: new Set() };

  const stack = [[x, y]];
  const visited = new Set([`${x},${y}`]);
  const stones = [];
  const liberties = new Set();

  while (stack.length) {
    const [cx, cy] = stack.pop();
    stones.push([cx, cy]);

    for (const [nx, ny] of getNeighbors(cx, cy)) {
      const value = board[ny][nx];
      if (value === EMPTY) {
        liberties.add(`${nx},${ny}`);
      } else if (value === color) {
        const key = `${nx},${ny}`;
        if (!visited.has(key)) {
          visited.add(key);
          stack.push([nx, ny]);
        }
      }
    }
  }

  return { stones, liberties };
}

function removeGroup(board, group) {
  for (const [x, y] of group.stones) {
    board[y][x] = EMPTY;
  }
}

function countStones(board) {
  let black = 0;
  let white = 0;
  for (const row of board) {
    for (const cell of row) {
      if (cell === BLACK) black += 1;
      if (cell === WHITE) white += 1;
    }
  }
  return { black, white };
}

function estimateTerritory(board) {
  const visited = new Set();
  let blackTerritory = 0;
  let whiteTerritory = 0;
  const size = board.length;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      if (board[y][x] !== EMPTY) continue;
      const key = `${x},${y}`;
      if (visited.has(key)) continue;

      const queue = [[x, y]];
      const area = [];
      const borders = new Set([EMPTY]);
      visited.add(key);

      while (queue.length) {
        const [cx, cy] = queue.pop();
        area.push([cx, cy]);

        for (const [nx, ny] of getNeighbors(cx, cy)) {
          const value = board[ny][nx];
          if (value === EMPTY) {
            const nKey = `${nx},${ny}`;
            if (!visited.has(nKey)) {
              visited.add(nKey);
              queue.push([nx, ny]);
            }
          } else {
            borders.add(value);
          }
        }
      }

      const borderColors = [...borders].filter((value) => value !== EMPTY);
      if (borderColors.length === 1) {
        if (borderColors[0] === BLACK) blackTerritory += area.length;
        if (borderColors[0] === WHITE) whiteTerritory += area.length;
      }
    }
  }

  return { blackTerritory, whiteTerritory };
}

function evaluateBoard(board, captures = state.captures) {
  const stones = countStones(board);
  const territory = estimateTerritory(board);
  const blackScore = stones.black + captures.black + territory.blackTerritory;
  const whiteScore = stones.white + captures.white + territory.whiteTerritory + KOMI;
  const total = Math.max(blackScore + whiteScore, 1);
  const blackWinrate = Math.max(5, Math.min(95, Math.round((blackScore / total) * 100)));
  return {
    stones,
    territory,
    blackScore,
    whiteScore,
    blackWinrate,
    whiteWinrate: 100 - blackWinrate
  };
}

function playMove(x, y) {
  if (state.board[y][x] !== EMPTY) return;

  const board = cloneBoard(state.board);
  board[y][x] = state.turn;
  const opponent = state.turn === BLACK ? WHITE : BLACK;
  const captured = [];

  for (const [nx, ny] of getNeighbors(x, y)) {
    if (board[ny][nx] !== opponent) continue;
    const enemyGroup = getGroup(board, nx, ny);
    if (enemyGroup.liberties.size === 0) {
      captured.push(...enemyGroup.stones);
      removeGroup(board, enemyGroup);
    }
  }

  const ownGroup = getGroup(board, x, y);
  if (ownGroup.liberties.size === 0) return;

  const snapshot = serializeBoard(board);
  if (state.positionHistory.has(snapshot)) return;

  const moveNo = state.moveNumber + 1;
  const colorName = state.turn === BLACK ? "黑" : "白";
  const point = formatPoint(x, y, state.size);

  state.board = board;
  state.moveNumber = moveNo;
  state.consecutivePasses = 0;
  state.positionHistory.add(snapshot);

  if (captured.length) {
    if (state.turn === BLACK) state.captures.black += captured.length;
    else state.captures.white += captured.length;
  }

  state.history.push({
    moveNo,
    color: state.turn,
    text: `${moveNo}. ${colorName} ${point}${captured.length ? `，同化 ${captured.length} 子` : ""}`,
    board: cloneBoard(board),
    captured
  });

  pushSnapshot(`${colorName} ${point}`);
  animateCaptured(captured, state.turn);
  state.turn = opponent;
  state.snapshots[state.snapshots.length - 1].turn = state.turn;
  render();
}

function passTurn() {
  if (state.finished || isReplayMode()) return;

  const moveNo = state.moveNumber + 1;
  const colorName = state.turn === BLACK ? "黑" : "白";
  state.history.push({
    moveNo,
    color: state.turn,
    text: `${moveNo}. ${colorName} 虚手`,
    board: cloneBoard(state.board),
    captured: []
  });
  state.moveNumber = moveNo;
  state.consecutivePasses += 1;

  if (state.consecutivePasses >= 2) {
    finishGame();
    return;
  }

  state.turn = state.turn === BLACK ? WHITE : BLACK;
  pushSnapshot(`${colorName} 虚手`);
  render();
}

function finishGame() {
  const result = evaluateBoard(state.board);
  const black = result.blackScore;
  const white = result.whiteScore;
  state.finished = true;
  state.winner = black > white ? BLACK : WHITE;
  state.winMargin = Math.abs(black - white).toFixed(1);
  pushSnapshot("终局");
  render();
}

function animateCaptured(captured, assimilator) {
  if (!captured.length) return;
  const assimilatorClass = assimilator === BLACK ? "black" : "white";

  captured.forEach(([x, y]) => {
    const oldStone = piecesLayerEl.querySelector(`.fx-stone[data-x="${x}"][data-y="${y}"]`);
    if (!oldStone) return;
    oldStone.classList.add("melting");

    const overlay = document.createElement("span");
    const oldIsBlack = oldStone.classList.contains("black");
    overlay.className = "stone assimilation-phase";
    positionPiece(overlay, x, y);
    overlay.style.setProperty("--blend-left", oldIsBlack ? "#1a1816" : "#f4ece1");
    overlay.style.setProperty("--blend-right", assimilator === BLACK ? "#1a1816" : "#f4ece1");
    overlay.style.opacity = "0";
    overlay.style.transform = "translate(-50%, -50%) scale(0.38, 0.82)";
    piecesLayerEl.appendChild(overlay);

    requestAnimationFrame(() => {
      overlay.style.transition = "transform 520ms ease, opacity 520ms ease, border-radius 320ms ease";
      overlay.style.opacity = "1";
      overlay.style.transform = "translate(-50%, -50%) scale(1, 1)";
    });

    window.setTimeout(() => {
      overlay.className = `stone ${assimilatorClass}`;
      overlay.style.transition = "transform 280ms ease, opacity 280ms ease";
      overlay.style.transform = "translate(-50%, -50%) scale(0.94)";
    }, 260);

    window.setTimeout(() => {
      overlay.remove();
      oldStone.remove();
    }, 700);
  });
}

function getCell(x, y) {
  return cells[y * state.size + x];
}

function renderBoard() {
  const board = getViewBoard();
  piecesLayerEl.innerHTML = "";
  const gooLayer = document.createElement("div");
  gooLayer.className = "goo-layer";
  const fxLayer = document.createElement("div");
  fxLayer.className = "fx-layer";

  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      const value = board[y][x];
      if (value === EMPTY) continue;

      const colorClass = value === BLACK ? "black" : "white";
      const left = x - 1 >= 0 ? board[y][x - 1] : EMPTY;
      const right = x + 1 < state.size ? board[y][x + 1] : EMPTY;
      const up = y - 1 >= 0 ? board[y - 1][x] : EMPTY;
      const down = y + 1 < state.size ? board[y + 1][x] : EMPTY;
      const hasSameNeighbor =
        left === value ||
        right === value ||
        up === value ||
        down === value;

      if (right === value) appendBlobLink(gooLayer, colorClass, "horizontal", x, y);
      if (down === value) appendBlobLink(gooLayer, colorClass, "vertical", x, y);

      if (hasSameNeighbor) {
        const gooStone = document.createElement("span");
        gooStone.className = `goo-stone ${colorClass}`;
        positionPiece(gooStone, x, y);
        gooLayer.appendChild(gooStone);
      }

      const fxStone = document.createElement("span");
      fxStone.className = `fx-stone stone ${colorClass}`;
      fxStone.dataset.x = String(x);
      fxStone.dataset.y = String(y);
      positionPiece(fxStone, x, y);
      fxLayer.appendChild(fxStone);
    }
  }

  piecesLayerEl.appendChild(gooLayer);
  piecesLayerEl.appendChild(fxLayer);
}

function appendBlobLink(layer, colorClass, orientation, x, y) {
  const link = document.createElement("span");
  link.className = `blob-link ${colorClass} ${orientation}`;
  positionPiece(link, x, y);
  layer.appendChild(link);
}

function positionPiece(el, x, y) {
  const cell = getCell(x, y);
  if (!cell) return;
  const centerX = cell.offsetLeft + (cell.offsetWidth / 2);
  const centerY = cell.offsetTop + (cell.offsetHeight / 2);
  el.style.left = `${centerX}px`;
  el.style.top = `${centerY}px`;
}

function renderHistory() {
  moveHistoryEl.innerHTML = "";
  state.history.forEach((item) => {
    const li = document.createElement("li");
    li.textContent = item.text;
    if (item.moveNo === state.replayIndex) li.classList.add("replay-focus");
    moveHistoryEl.appendChild(li);
  });
  moveHistoryEl.scrollTop = moveHistoryEl.scrollHeight;
}

function renderFinalBoard() {
  finalBoardEl.innerHTML = "";
  const board = getViewBoard();
  finalBoardEl.style.setProperty("--mini-grid-size", String(state.size));
  for (let y = 0; y < state.size; y += 1) {
    for (let x = 0; x < state.size; x += 1) {
      const cell = document.createElement("div");
      cell.className = "final-cell";
      if (board[y][x] === BLACK) cell.classList.add("black");
      if (board[y][x] === WHITE) cell.classList.add("white");
      finalBoardEl.appendChild(cell);
    }
  }
}

function renderStatus(result) {
  const view = getViewSnapshot();
  if (isReplayMode()) {
    turnTextEl.textContent = `回放 ${view.moveNumber} 手`;
    statusBadgeEl.textContent = view.label;
    statusBadgeEl.className = "status-badge finished";
    resultSummaryEl.textContent = `当前正在回放第 ${view.moveNumber} 手后的局面：${view.label}。该时刻提子为黑 ${view.captures.black}、白 ${view.captures.white}。点击“回到实战”可继续当前对局。`;
    return;
  }

  if (state.finished) {
    const winnerName = state.winner === BLACK ? "黑棋" : "白棋";
    turnTextEl.textContent = `${winnerName} 胜`;
    statusBadgeEl.textContent = `终局 ${winnerName}`;
    statusBadgeEl.className = "status-badge finished";
    resultSummaryEl.textContent = `${winnerName} 以 ${state.winMargin} 目获胜。最终估值：黑 ${result.blackScore.toFixed(1)}，白 ${result.whiteScore.toFixed(1)}（白贴目 ${KOMI}）。上方记录保留了每一步；下方缩略棋盘展示当前终局局面。`;
    return;
  }

  const isBlackTurn = state.turn === BLACK;
  turnTextEl.textContent = `${isBlackTurn ? "黑子" : "白子"}落子`;
  statusBadgeEl.textContent = isBlackTurn ? "轮到黑方" : "轮到白方";
  statusBadgeEl.className = `status-badge ${isBlackTurn ? "black" : "white"}`;
  resultSummaryEl.textContent = `对局进行中。当前已提子：黑 ${state.captures.black}，白 ${state.captures.white}。连续两次虚手后自动终局并计算胜负。`;
}

function renderMetrics(result) {
  const view = getViewSnapshot();
  blackCountEl.textContent = String(result.stones.black);
  whiteCountEl.textContent = String(result.stones.white);
  moveCountEl.textContent = String(view.moveNumber);
  blackWinrateEl.textContent = `${result.blackWinrate}%`;
  whiteWinrateEl.textContent = `${result.whiteWinrate}%`;
  blackWinrateBarEl.style.width = `${result.blackWinrate}%`;
  whiteWinrateBarEl.style.width = `${result.whiteWinrate}%`;
}

function render() {
  syncSizeButtons();
  const result = evaluateBoard(getViewBoard(), getViewSnapshot().captures);
  renderBoard();
  renderHistory();
  renderStatus(result);
  renderMetrics(result);
  renderFinalBoard();
  passBtn.disabled = state.finished || isReplayMode();
  undoBtn.disabled = state.history.length === 0 || isReplayMode();
  replayPrevBtn.disabled = state.replayIndex === 0;
  replayNextBtn.disabled = state.replayIndex === state.snapshots.length - 1;
  replayLiveBtn.disabled = !isReplayMode();
  exportSgfBtn.disabled = state.history.length === 0;
}

restartBtn.addEventListener("click", () => {
  state = createInitialState(state.size);
  initBoard();
});

rulesBtn.addEventListener("click", openRules);
closeRulesBtn.addEventListener("click", closeRules);
rulesBackdrop.addEventListener("click", closeRules);
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeRules();
});

passBtn.addEventListener("click", passTurn);
undoBtn.addEventListener("click", undoMove);
replayPrevBtn.addEventListener("click", () => {
  if (state.replayIndex > 0) {
    state.replayIndex -= 1;
    render();
  }
});
replayNextBtn.addEventListener("click", () => {
  if (state.replayIndex < state.snapshots.length - 1) {
    state.replayIndex += 1;
    render();
  }
});
replayLiveBtn.addEventListener("click", () => {
  state.replayIndex = state.snapshots.length - 1;
  render();
});
exportSgfBtn.addEventListener("click", exportSgf);
sizeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    const size = Number(button.dataset.size);
    if (Number.isNaN(size) || size === state.size) return;
    state = createInitialState(size);
    initBoard();
  });
});

initBoard();

function formatPoint(x, y, size) {
  const labels = "ABCDEFGHJKLMNOPQRST";
  return `${labels[x]}${size - y}`;
}

function undoMove() {
  if (!state.history.length || isReplayMode()) return;
  state.history.pop();
  rebuildStateFromHistory();
  render();
}

function rebuildStateFromHistory() {
  const moves = [...state.history];
  const size = state.size;
  state = createInitialState(size);

  for (const entry of moves) {
    if (entry.text.includes("虚手")) {
      state.history.push(entry);
      state.moveNumber = entry.moveNo;
      state.consecutivePasses += 1;
      if (state.consecutivePasses >= 2) {
        const result = evaluateBoard(state.board);
        state.finished = true;
        state.winner = result.blackScore > result.whiteScore ? BLACK : WHITE;
        state.winMargin = Math.abs(result.blackScore - result.whiteScore).toFixed(1);
        pushSnapshot("终局");
      } else {
        const colorName = state.turn === BLACK ? "黑" : "白";
        state.turn = state.turn === BLACK ? WHITE : BLACK;
        pushSnapshot(`${colorName} 虚手`);
      }
      continue;
    }

    const [pointPart] = entry.text.split("，");
    const point = pointPart.split(" ").pop();
    const { x, y } = parsePoint(point, size);
    playMoveSilently(x, y);
  }
}

function playMoveSilently(x, y) {
  const board = cloneBoard(state.board);
  board[y][x] = state.turn;
  const opponent = state.turn === BLACK ? WHITE : BLACK;
  let capturedCount = 0;

  for (const [nx, ny] of getNeighbors(x, y)) {
    if (board[ny][nx] !== opponent) continue;
    const enemyGroup = getGroup(board, nx, ny);
    if (enemyGroup.liberties.size === 0) {
      capturedCount += enemyGroup.stones.length;
      removeGroup(board, enemyGroup);
    }
  }

  state.board = board;
  state.moveNumber += 1;
  state.consecutivePasses = 0;
  state.positionHistory.add(serializeBoard(board));
  if (capturedCount) {
    if (state.turn === BLACK) state.captures.black += capturedCount;
    else state.captures.white += capturedCount;
  }

  const colorName = state.turn === BLACK ? "黑" : "白";
  const point = formatPoint(x, y, state.size);
  state.history.push({
    moveNo: state.moveNumber,
    color: state.turn,
    text: `${state.moveNumber}. ${colorName} ${point}${capturedCount ? `，同化 ${capturedCount} 子` : ""}`,
    board: cloneBoard(board),
    captured: []
  });
  state.turn = opponent;
  pushSnapshot(`${colorName} ${point}`);
}

function parsePoint(point, size) {
  const labels = "ABCDEFGHJKLMNOPQRST";
  const x = labels.indexOf(point[0]);
  const y = size - Number(point.slice(1));
  return { x, y };
}

function syncSizeButtons() {
  sizeButtons.forEach((button) => {
    button.classList.toggle("active", Number(button.dataset.size) === state.size);
  });
}

function exportSgf() {
  const labels = "abcdefghijklmnopqrstuvwxyz";
  const moveNodes = [];
  for (const entry of state.history) {
    if (entry.text.includes("虚手")) {
      moveNodes.push(`;${entry.color === BLACK ? "B" : "W"}[]`);
      continue;
    }
    const point = entry.text.split(" ")[2].replace(/，.*/, "");
    const { x, y } = parsePoint(point, state.size);
    moveNodes.push(`;${entry.color === BLACK ? "B" : "W"}[${labels[x]}${labels[y]}]`);
  }
  const sgf = `(;GM[1]FF[4]CA[UTF-8]SZ[${state.size}]KM[${KOMI}]PB[黑]PW[白]${moveNodes.join("")})`;
  const blob = new Blob([sgf], { type: "application/x-go-sgf" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `liquid-go-${state.size}x${state.size}.sgf`;
  link.click();
  URL.revokeObjectURL(url);
}

function openRules() {
  rulesModal.classList.remove("hidden");
  rulesModal.setAttribute("aria-hidden", "false");
}

function closeRules() {
  rulesModal.classList.add("hidden");
  rulesModal.setAttribute("aria-hidden", "true");
}
