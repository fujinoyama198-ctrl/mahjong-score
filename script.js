// ========================================
// データ・設定
// ========================================

let players = [];
let kyotaku = 0;
let historyList = [];
let undoStack = [];

let dealerIndex = 0;
let roundWind = "東";
let handNumber = 1;
let honbaCount = 0;
let gameEnded = false;
let riichiPlayers = [];

// 三麻の空席位置（top / right / bottom / left）
let emptySeatPosition = "left";

let lastSetup = null;
let currentResultSaved = false;

const STORAGE_KEY = "mahjongScoreHistory";


// ========================================
// 保存データ
// ========================================

function loadMatchHistory() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return Array.isArray(data) ? data : [];
    } catch (e) {
        console.error("対局履歴の読み込みに失敗しました。", e);
        return [];
    }
}

function saveMatchHistory(data) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
        return true;
    } catch (e) {
        alert("記録を保存できませんでした。ブラウザの保存容量を確認してください。");
        console.error(e);
        return false;
    }
}


// ========================================
// ホーム画面
// ========================================

function showHome() {
    document.getElementById("homeView").hidden = false;
    document.getElementById("gameView").hidden = true;
    document.getElementById("winView").hidden = true;
    document.getElementById("resultView").hidden = true;

    closeDrawModal();
    closeGameMenu();

    renderHome();
    window.scrollTo(0, 0);
}

function renderHome() {
    renderSetup();
    renderStatistics();
    renderMatchHistory();
}

function renderSetup() {
    const count = Number(document.getElementById("gameMode").value);
    const area = document.getElementById("players");
    const dealerSelect = document.getElementById("dealer");

    const previousNames = [...area.querySelectorAll("input")]
        .map(input => input.value);

    const names = Array.from({ length: count }, (_, i) =>
        previousNames[i] || `Player ${i + 1}`
    );

    const seats = ["東家", "南家", "西家", "北家"];

    area.innerHTML = names.map((name, i) => `
        <div class="player">
            <h3>${seats[i]}</h3>
            <label>プレイヤー名</label>
            <input
                value="${escapeHtml(name)}"
                maxlength="20"
                placeholder="プレイヤー名"
            >
        </div>
    `).join("");

    dealerSelect.innerHTML = names.map((name, i) =>
        `<option value="${i}">${seats[i]}：${escapeHtml(name)}</option>`
    ).join("");
}

function startGame() {
    const count = Number(document.getElementById("gameMode").value);
    const initial = count === 4 ? 25000 : 35000;

    const names = [...document.querySelectorAll("#players input")]
        .map((input, i) => input.value.trim() || `Player ${i + 1}`);

    const selectedDealer = Number(document.getElementById("dealer").value);

    lastSetup = {
        count,
        names: [...names],
        dealer: selectedDealer,
        emptySeatPosition: count === 3 ? emptySeatPosition : "left"
    };

    if (count === 3) {
        emptySeatPosition = lastSetup.emptySeatPosition;
    }

    players = names.map(name => ({
        name,
        score: initial
    }));

    dealerIndex = selectedDealer;
    riichiPlayers = Array(count).fill(false);

    kyotaku = 0;
    historyList = [];
    undoStack = [];

    roundWind = "東";
    handNumber = 1;
    honbaCount = 0;
    gameEnded = false;
    currentResultSaved = false;

    document.getElementById("homeView").hidden = true;
    document.getElementById("gameView").hidden = false;
    document.getElementById("winView").hidden = true;
    document.getElementById("resultView").hidden = true;

    renderTenpaiOptions();
    updateDisplay();

    window.scrollTo(0, 0);
}


// ========================================
// 共通処理
// ========================================

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[c]);
}


// ========================================
// プレイヤーの風
// ========================================

function getPlayerWind(index) {
    const count = players.length;
    const relative = (index - dealerIndex + count) % count;

    return ["東", "南", "西", "北"][relative];
}


// ========================================
// 対局画面更新
// ========================================

function updateDisplay() {
    const board = document.getElementById("scoreBoard");
    const positions = ["top", "right", "bottom", "left"];
    const seatMap = {};

    const availablePositions = positions.filter(position =>
        players.length === 4 || position !== emptySeatPosition
    );

    players.forEach((player, index) => {
        seatMap[availablePositions[index]] = index;
    });

    board.innerHTML = `
        ${positions.map(position => {
            const playerIndex = seatMap[position];

            if (playerIndex === undefined) {
                return `
                    <div class="seat-slot seat-${position} empty-seat">
                        <div class="empty-seat-card">
                            <span class="empty-seat-icon">＋</span>
                            <strong>空席</strong>
                            <small>プレイヤーなし</small>
                        </div>
                    </div>
                `;
            }

            const p = players[playerIndex];

            const scoreClass = p.score < 0
                ? "negative-score"
                : p.score === 0
                    ? "zero-score"
                    : "";

            const riichi = riichiPlayers[playerIndex];

            return `
                <div class="seat-slot seat-${position}">
                    <div class="score-card seat-card" data-position="${position}">
                        <h3>
                            ${getPlayerWind(playerIndex)}家
                            ${playerIndex === dealerIndex ? "（親）" : ""}
                        </h3>

                        <div class="player-name-row">
                            <span class="player-name ${riichi ? "riichi-name" : ""}">
                                ${escapeHtml(p.name)}
                            </span>
                            ${riichi ? '<span class="riichi-label">立直中</span>' : ""}
                        </div>

                        <strong class="seat-score ${scoreClass}">
                            ${p.score.toLocaleString()}点
                        </strong>

                        <div class="player-actions">
                            <button class="${riichi ? "riichi-active" : ""}"
                                onclick="toggleRiichi(${playerIndex})" ${gameEnded ? "disabled" : ""}>
                                ${riichi ? "立直解除" : "立直"}
                            </button>

                            <button class="ron-button"
                                onclick="startWinInput(${playerIndex}, 'ron')" ${gameEnded ? "disabled" : ""}>
                                ロン
                            </button>

                            <button class="tsumo-button"
                                onclick="startWinInput(${playerIndex}, 'tsumo')" ${gameEnded ? "disabled" : ""}>
                                ツモ
                            </button>
                        </div>
                    </div>
                </div>
            `;
        }).join("")}

        <div class="table-center">
            <div id="roundDisplay" class="round-display">
                ${roundWind}${handNumber}局
                <small>本場 ${honbaCount}本 ／ 親：${escapeHtml(players[dealerIndex].name)}</small>
            </div>

            <div class="table-center-pot" id="pot">
                供託：${kyotaku}本（${(kyotaku * 1000).toLocaleString()}点）
            </div>

            <p id="scoreTotal" class="total">
                合計：${players.reduce((sum, p) => sum + p.score, 0).toLocaleString()}点
            </p>

            <div class="center-actions">
                <button onclick="openDrawModal()" class="draw-button" ${gameEnded ? "disabled" : ""}>
                    流局
                </button>

                <button onclick="openGameMenu()" class="menu-button"
                    aria-label="メニューを開く" title="メニュー">
                    <span></span>
                    <span></span>
                    <span></span>
                </button>
            </div>
        </div>
    `;

    const seatControls = document.getElementById("seatControls");

    if (seatControls) {
        seatControls.hidden = players.length !== 3;

        const selector = document.getElementById("emptySeatSelect");
        if (selector) selector.value = emptySeatPosition;
    }

    const options = players.map((p, i) =>
        `<option value="${i}">${escapeHtml(p.name)}</option>`
    ).join("");

    document.getElementById("winner").innerHTML = options;
    document.getElementById("loser").innerHTML = options;

    renderHistory();
}


// ========================================
// 対局メニュー
// ========================================

function openGameMenu() {
    document.getElementById("gameMenu").hidden = false;
}

function closeGameMenu() {
    document.getElementById("gameMenu").hidden = true;
}

function changeEmptySeatPosition(position) {
    if (players.length !== 3) return;

    if (!["top", "right", "bottom", "left"].includes(position)) return;

    emptySeatPosition = position;

    if (lastSetup && players.length === 3) {
        lastSetup.emptySeatPosition = position;
    }

    updateDisplay();
}


// ========================================
// 和了入力画面
// ========================================

function startWinInput(index, type) {
    if (gameEnded) return;

    document.getElementById("winType").value = type;
    document.getElementById("winner").value = index;

    document.getElementById("loser").value =
        (index + 1) % players.length;

    document.getElementById("han").value = "1";
    document.getElementById("fu").value = "30";
    document.getElementById("special").value = "normal";

    changeSpecial();
    changeWinType();
    previewScore();

    document.getElementById("gameView").hidden = true;
    document.getElementById("winView").hidden = false;

    window.scrollTo(0, 0);
}

function cancelWinInput() {
    document.getElementById("winView").hidden = true;
    document.getElementById("gameView").hidden = false;

    updateDisplay();
    window.scrollTo(0, 0);
}

function changeHan() {
    previewScore();
}

function changeWinType() {
    const isRon =
        document.getElementById("winType").value === "ron";

    document.getElementById("loserArea").style.display =
        isRon ? "block" : "none";

    previewScore();
}

function changeSpecial() {
    const special = document.getElementById("special").value;
    const han = document.getElementById("han");
    const fu = document.getElementById("fu");

    if (special === "chiitoi") {
        fu.value = "25";
        fu.disabled = true;
        han.value = "2";
        han.disabled = true;

    } else if (special.startsWith("yakuman")) {
        han.value = "13";
        fu.value = "30";
        han.disabled = true;
        fu.disabled = true;

    } else {
        han.disabled = false;
        fu.disabled = false;

        if (han.value === "13") {
            han.value = "1";
        }
    }

    previewScore();
}


// ========================================
// 点数計算
// ========================================

function round100(value) {
    return Math.ceil(value / 100) * 100;
}

function getBasePoint(han, fu, yakumanMultiplier = 1) {
    if (han >= 13) {
        return 8000 * yakumanMultiplier;
    }

    const base = fu * Math.pow(2, han + 2);

    if (han >= 11) return 6000;
    if (han >= 8) return 4000;
    if (han >= 6) return 3000;
    if (han >= 5 || base >= 2000) return 2000;

    return base;
}

function calculatePayments() {
    const winner = Number(document.getElementById("winner").value);
    const han = Number(document.getElementById("han").value);
    const fu = Number(document.getElementById("fu").value);
    const special = document.getElementById("special").value;
    const type = document.getElementById("winType").value;

    if (gameEnded) {
        throw new Error("対局は終了しています。");
    }

    if (!Number.isInteger(winner) || !players[winner]) {
        throw new Error("和了者を選択してください。");
    }

    // 役満倍率を取得
    const yakumanMultiplier = special.startsWith("yakuman")
        ? Number(special.replace("yakuman", ""))
        : 1;

    const base = getBasePoint(han, fu, yakumanMultiplier);

    const isDealer = winner === dealerIndex;
    const payments = [];

    let loser = -1;

    if (type === "ron") {
        loser = Number(document.getElementById("loser").value);

        if (!Number.isInteger(loser) || !players[loser]) {
            throw new Error("放銃者を選択してください。");
        }

        if (loser === winner) {
            throw new Error("和了者と放銃者を別々に選択してください。");
        }
    }

    players.forEach((p, i) => {
        if (i === winner) return;

        let payment = 0;

        if (type === "ron") {
            if (i === loser) {
                payment = round100(base * (isDealer ? 6 : 4));
                payment += honbaCount * 300;
            }

        } else {
            payment = round100(
                base * (isDealer || i === dealerIndex ? 2 : 1)
            );

            payment += honbaCount * 100;
        }

        if (payment > 0) {
            payments.push({
                index: i,
                amount: payment
            });
        }
    });

    const total = payments.reduce((sum, p) => sum + p.amount, 0);
    const pot = kyotaku * 1000;

    return {
        winner,
        loser,
        payments,
        total,
        pot,
        han,
        fu,
        special,
        type,
        yakumanMultiplier
    };
}

function previewScore() {
    const preview = document.getElementById("preview");

    if (!players.length) return;

    try {
        const result = calculatePayments();

        const specialText = result.special.startsWith("yakuman")
            ? `${result.yakumanMultiplier}倍役満`
            : result.special === "chiitoi"
                ? "七対子"
                : `${result.han}飜 ${result.fu}符`;

        preview.innerHTML = `
            <strong>支払い予定</strong><br>
            和了者：${escapeHtml(players[result.winner].name)}<br>
            役・翻符：${specialText}<br>
            和了点：${result.total.toLocaleString()}点<br>
            供託：${result.pot.toLocaleString()}点<br>
            合計獲得：
            <strong>
                ${(result.total + result.pot).toLocaleString()}点
            </strong>
        `;

    } catch (e) {
        preview.textContent = e.message;
    }
}


// ========================================
// 取り消し用保存
// ========================================

function saveUndo() {
    undoStack.push({
        scores: players.map(p => p.score),
        kyotaku,
        history: [...historyList],
        dealerIndex,
        roundWind,
        handNumber,
        honbaCount,
        gameEnded,
        riichiPlayers: [...riichiPlayers]
    });
}


// ========================================
// 局進行
// ========================================

function advanceRound(dealerContinues) {
    riichiPlayers = Array(players.length).fill(false);

    if (dealerContinues) {
        honbaCount++;
        return;
    }

    honbaCount = 0;
    dealerIndex = (dealerIndex + 1) % players.length;

    handNumber++;

    if (handNumber > players.length) {
        handNumber = 1;

        if (roundWind === "東") {
            roundWind = "南";
        } else {
            gameEnded = true;
        }
    }
}


// ========================================
// 対局終了判定・画面切り替え
// ========================================

function checkBust() {
    const bustPlayer = players.find(p => p.score < 0);

    if (!bustPlayer) return false;

    gameEnded = true;
    riichiPlayers = Array(players.length).fill(false);

    historyList.unshift(
        `飛び終了：${bustPlayer.name} ${bustPlayer.score.toLocaleString()}点`
    );

    return true;
}

function finishGame(reason) {
    if (currentResultSaved) return;

    gameEnded = true;
    riichiPlayers = Array(players.length).fill(false);
    currentResultSaved = true;

    const ranking = players
        .map((p, i) => ({
            name: p.name,
            score: p.score,
            originalIndex: i
        }))
        .sort((a, b) => b.score - a.score);

    const record = {
        id: Date.now(),
        date: new Date().toISOString(),
        mode: players.length,
        reason,
        ranking,
        history: [...historyList]
    };

    const records = loadMatchHistory();
    records.unshift(record);

    saveMatchHistory(records);

    showResult(record);
}

function showResult(record) {
    document.getElementById("homeView").hidden = true;
    document.getElementById("gameView").hidden = true;
    document.getElementById("winView").hidden = true;
    document.getElementById("resultView").hidden = false;

    document.getElementById("resultReason").textContent =
        record.reason;

    document.getElementById("finalRanking").innerHTML =
        record.ranking.map((p, i) => `
            <div class="ranking-item ${i === 0 ? "first" : ""}">
                <span class="rank-number">${i + 1}位</span>
                <span class="rank-name">${escapeHtml(p.name)}</span>
                <span class="rank-score">
                    ${p.score.toLocaleString()}点
                </span>
            </div>
        `).join("");

    document.getElementById("resultInfo").innerHTML = `
        <div class="result-info-row">
            <span>対局人数</span>
            <strong>${record.mode}人麻雀</strong>
        </div>
        <div class="result-info-row">
            <span>終了理由</span>
            <strong>${escapeHtml(record.reason)}</strong>
        </div>
        <div class="result-info-row">
            <span>対局日時</span>
            <strong>${formatDate(record.date)}</strong>
        </div>
    `;

    window.scrollTo(0, 0);
}


// ========================================
// 和了確定
// ========================================

function applyWin() {
    try {
        const result = calculatePayments();

        saveUndo();

        result.payments.forEach(p => {
            players[p.index].score -= p.amount;
        });

        players[result.winner].score += result.total + result.pot;

        kyotaku = 0;

        const paymentText = result.payments.map(p =>
            `${players[p.index].name} -${p.amount.toLocaleString()}点`
        ).join(" / ");

        historyList.unshift(
            `${roundWind}${handNumber}局 ${players[result.winner].name} ` +
            `${result.type === "ron" ? "ロン" : "ツモ"} ` +
            `${result.special.startsWith("yakuman")
                ? result.yakumanMultiplier + "倍役満"
                : result.special === "chiitoi"
                    ? "七対子"
                    : result.han + "飜 " + result.fu + "符"} ` +
            `獲得 ${(result.total + result.pot).toLocaleString()}点 ` +
            `(${paymentText})`
        );

        const busted = checkBust();

        if (busted) {
            finishGame("飛び終了");
            return;
        }

        advanceRound(result.winner === dealerIndex);

        if (gameEnded) {
            finishGame("南場終了");
            return;
        }

        document.getElementById("winView").hidden = true;
        document.getElementById("gameView").hidden = false;

        updateDisplay();
        window.scrollTo(0, 0);

        alert("和了を確定しました。");

    } catch (e) {
        alert(e.message);
    }
}


// ========================================
// 立直
// ========================================

function toggleRiichi(index) {
    if (gameEnded) return;

    if (riichiPlayers[index]) {
        saveUndo();

        riichiPlayers[index] = false;
        players[index].score += 1000;
        kyotaku--;

    } else {
        if (players[index].score < 1000) {
            alert("立直に必要な1,000点がありません。");
            return;
        }

        saveUndo();

        riichiPlayers[index] = true;
        players[index].score -= 1000;
        kyotaku++;
    }

    updateDisplay();
}


// ========================================
// 流局
// ========================================

function openDrawModal() {
    if (gameEnded) return;

    renderTenpaiOptions();

    document.getElementById("drawType").value = "normal";
    document.getElementById("drawModal").hidden = false;

    updateDrawPreview();
}

function closeDrawModal() {
    document.getElementById("drawModal").hidden = true;
}

function renderTenpaiOptions() {
    const area = document.getElementById("tenpaiPlayers");

    if (!area) return;

    area.innerHTML = players.map((p, i) => `
        <label class="tenpai-option">
            <input
                type="checkbox"
                value="${i}"
                onchange="updateDrawPreview()"
            >
            ${escapeHtml(p.name)}
        </label>
    `).join("");
}

function getTenpaiPlayers() {
    return [...document.querySelectorAll(
        "#tenpaiPlayers input:checked"
    )].map(input => Number(input.value));
}

function updateDrawPreview() {
    const tenpai = getTenpaiPlayers();
    const noten = players.length - tenpai.length;
    const totalPenalty = players.length === 4 ? 3000 : 2000;

    let text = "";

    if (tenpai.length === 0 || noten === 0) {
        text = "ノーテン罰符：0点";
    } else {
        const gain = totalPenalty / tenpai.length;
        const loss = totalPenalty / noten;

        text =
            `テンパイ者：${tenpai.length}人<br>` +
            `ノーテン者：${noten}人<br>` +
            `テンパイ者は各 ${gain.toLocaleString()}点受け取り<br>` +
            `ノーテン者は各 ${loss.toLocaleString()}点支払い`;
    }

    const type = document.getElementById("drawType").value;

    if (type !== "normal") {
        text += `<br><br>途中流局：${escapeHtml(type)}<br>親は連荘します。`;

    } else if (tenpai.includes(dealerIndex)) {
        text += "<br><br>親がテンパイしているため連荘します。";

    } else {
        text += "<br><br>親がノーテンのため親交代します。";
    }

    document.getElementById("drawPreview").innerHTML = text;
}

function applyDraw() {
    if (gameEnded) return;

    const tenpai = getTenpaiPlayers();
    const type = document.getElementById("drawType").value;

    const totalPenalty = players.length === 4 ? 3000 : 2000;
    const tenpaiCount = tenpai.length;

    const noten = players
        .map((p, i) => i)
        .filter(i => !tenpai.includes(i));

    saveUndo();

    if (tenpaiCount > 0 && noten.length > 0) {
        const gain = totalPenalty / tenpaiCount;
        const loss = totalPenalty / noten.length;

        tenpai.forEach(i => {
            players[i].score += gain;
        });

        noten.forEach(i => {
            players[i].score -= loss;
        });
    }

    const isAbortive = type !== "normal";
    const dealerTenpai = tenpai.includes(dealerIndex);
    const dealerContinues = isAbortive || dealerTenpai;

    const tenpaiNames = tenpai.length
        ? tenpai.map(i => players[i].name).join("・")
        : "なし";

    historyList.unshift(
        `${roundWind}${handNumber}局 ` +
        `${type === "normal" ? "通常流局" : type} ` +
        `テンパイ：${tenpaiNames} ` +
        `ノーテン罰符：${
            tenpaiCount > 0 && noten.length > 0
                ? totalPenalty.toLocaleString() + "点"
                : "なし"
        } ` +
        `${dealerContinues ? "親連荘" : "親交代"}`
    );

    const busted = checkBust();

    closeDrawModal();

    if (busted) {
        finishGame("飛び終了");
        return;
    }

    advanceRound(dealerContinues);

    if (gameEnded) {
        finishGame("南場終了");
        return;
    }

    updateDisplay();
    alert("流局を確定しました。");
}


// ========================================
// 操作取り消し
// ========================================

function undoLast() {
    if (!undoStack.length) {
        alert("取り消せる操作がありません。");
        return;
    }

    const previous = undoStack.pop();

    players.forEach((p, i) => {
        p.score = previous.scores[i];
    });

    kyotaku = previous.kyotaku;
    historyList = previous.history;
    dealerIndex = previous.dealerIndex;
    roundWind = previous.roundWind;
    handNumber = previous.handNumber;
    honbaCount = previous.honbaCount;
    gameEnded = previous.gameEnded;

    riichiPlayers = previous.riichiPlayers
        ? [...previous.riichiPlayers]
        : Array(players.length).fill(false);

    closeDrawModal();

    document.getElementById("winView").hidden = true;
    document.getElementById("gameView").hidden = false;

    updateDisplay();
    window.scrollTo(0, 0);
}


// ========================================
// 履歴表示
// ========================================

function renderHistory() {
    const area = document.getElementById("history");

    area.innerHTML = historyList.length
        ? historyList.map(item =>
            `<div class="history-item">${escapeHtml(item)}</div>`
        ).join("")
        : "<p>まだ対局履歴はありません。</p>";
}


// ========================================
// 統計
// ========================================

function renderStatistics() {
    const records = loadMatchHistory();

    const totalMatches = records.length;
    const firstPlaces = records.reduce((sum, record) =>
        sum + (record.ranking?.[0]?.name ? 1 : 0), 0
    );

    const overall = document.getElementById("overallStats");

    overall.innerHTML = `
        <div class="stat-grid">
            <div class="stat-card">
                <small>総対局数</small>
                <strong>${totalMatches}回</strong>
            </div>
            <div class="stat-card">
                <small>記録上の1位数</small>
                <strong>${firstPlaces}回</strong>
            </div>
        </div>
    `;

    // プレイヤー別統計
    const playerMap = {};

    records.forEach(record => {
        if (!Array.isArray(record.ranking)) return;

        record.ranking.forEach((player, index) => {
            if (!playerMap[player.name]) {
                playerMap[player.name] = {
                    games: 0,
                    rankTotal: 0,
                    first: 0,
                    scores: 0
                };
            }

            const data = playerMap[player.name];

            data.games++;
            data.rankTotal += index + 1;
            data.scores += player.score;

            if (index === 0) {
                data.first++;
            }
        });
    });

    const playerArea = document.getElementById("playerStats");
    const names = Object.keys(playerMap);

    playerArea.innerHTML = names.length
        ? names.map(name => {
            const data = playerMap[name];
            const averageRank = data.rankTotal / data.games;
            const firstRate = data.first / data.games * 100;
            const averageScore = data.scores / data.games;

            return `
                <div class="player-stat">
                    <h3>${escapeHtml(name)}</h3>
                    <p>対局数：${data.games}回</p>
                    <p>平均順位：${averageRank.toFixed(2)}位</p>
                    <p>1位率：${firstRate.toFixed(1)}%</p>
                    <p>平均得点：${Math.round(averageScore).toLocaleString()}点</p>
                </div>
            `;
        }).join("")
        : "<p>まだ統計データがありません。</p>";

    // 日別収支
    renderDailyStats(records);
}


// ========================================
// 日別収支
// ========================================

function renderDailyStats(records) {
    const area = document.getElementById("dailyStats");

    // 日付ごと・プレイヤーごとに収支を集計
    const dailyMap = new Map();

    records.forEach(record => {
        if (!Array.isArray(record.ranking)) return;

        const date = new Date(record.date);

        if (Number.isNaN(date.getTime())) return;

        // ローカル時間で日付を取得
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, "0");
        const day = String(date.getDate()).padStart(2, "0");

        const dateKey = `${year}-${month}-${day}`;

        if (!dailyMap.has(dateKey)) {
            dailyMap.set(dateKey, new Map());
        }

        const dailyPlayers = dailyMap.get(dateKey);

        // 対局開始時の持ち点
        const initialScore = Number(record.mode) === 4
            ? 25000
            : 35000;

        record.ranking.forEach(player => {
            const name = player.name;
            const score = Number(player.score);

            if (!Number.isFinite(score)) return;

            const profit = score - initialScore;

            dailyPlayers.set(
                name,
                (dailyPlayers.get(name) || 0) + profit
            );
        });
    });

    // 新しい日付から表示
    const dates = [...dailyMap.keys()].sort((a, b) =>
        b.localeCompare(a)
    );

    if (dates.length === 0) {
        area.innerHTML = `
            <h3>日別収支</h3>
            <p>まだ収支データがありません。</p>
        `;
        return;
    }

    area.innerHTML = `
        <h3>日別収支</h3>

        ${dates.map(dateKey => {
            const dailyPlayers = dailyMap.get(dateKey);

            const [year, month, day] = dateKey.split("-");

            const playerRows = [...dailyPlayers.entries()]
                .sort((a, b) => b[1] - a[1])
                .map(([name, profit]) => {
                    const className = profit > 0
                        ? "daily-positive"
                        : profit < 0
                            ? "daily-negative"
                            : "daily-zero";

                    const sign = profit > 0
                        ? "+"
                        : profit < 0
                            ? "-"
                            : "±";

                    return `
                        <div class="daily-player">
                            <span>${escapeHtml(name)}</span>
                            <strong class="${className}">
                                ${sign}${Math.abs(profit).toLocaleString()}点
                            </strong>
                        </div>
                    `;
                }).join("");

            return `
                <div class="daily-group">
                    <h3>${Number(month)}月${Number(day)}日</h3>
                    ${playerRows}
                </div>
            `;
        }).join("")}
    `;
}


// ========================================
// 過去対局一覧
// ========================================

function formatDate(dateString) {
    const date = new Date(dateString);

    if (Number.isNaN(date.getTime())) return "日時不明";

    return date.toLocaleString("ja-JP");
}

function renderMatchHistory() {
    const records = loadMatchHistory();
    const area = document.getElementById("matchHistory");

    area.innerHTML = records.length
        ? records.map(record => `
            <div class="match-item">
                <strong>${record.mode}人麻雀 ／ ${escapeHtml(record.reason)}</strong>
                <small>${formatDate(record.date)}</small>
                ${record.ranking.map((p, i) => `
                    <p>
                        ${i + 1}位：${escapeHtml(p.name)}
                        ／ ${p.score.toLocaleString()}点
                    </p>
                `).join("")}
                <button
                    class="secondary"
                    onclick="deleteMatch(${Number(record.id)})"
                >
                    この記録を削除
                </button>
            </div>
        `).join("")
        : "<p>過去の対局記録はありません。</p>";
}

function deleteMatch(id) {
    if (!confirm("この対局記録を削除しますか？")) return;

    const records = loadMatchHistory()
        .filter(record => record.id !== id);

    saveMatchHistory(records);
    renderStatistics();
    renderMatchHistory();
}

function clearHistory() {
    if (!confirm("すべての対局記録を削除しますか？")) return;

    saveMatchHistory([]);
    renderStatistics();
    renderMatchHistory();
}


// ========================================
// ホームへ戻る・再戦
// ========================================

function goHome() {
    showHome();
}

function returnHomeConfirm() {
    if (!confirm("現在の対局を中断してホームに戻りますか？\nこの対局の結果は保存されません。")) {
        return;
    }

    showHome();
}

function rematch() {
    if (!lastSetup) {
        showHome();
        return;
    }

    document.getElementById("gameMode").value =
        String(lastSetup.count);

    if (lastSetup.count === 3 && lastSetup.emptySeatPosition) {
        emptySeatPosition = lastSetup.emptySeatPosition;
    }

    renderSetup();

    document.querySelectorAll("#players input").forEach((input, i) => {
        input.value = lastSetup.names[i] || `Player ${i + 1}`;
    });

    document.getElementById("dealer").value =
        String(lastSetup.dealer);

    startGame();
}


// ========================================
// 初期起動
// ========================================

document.addEventListener("DOMContentLoaded", () => {
    renderHome();
});