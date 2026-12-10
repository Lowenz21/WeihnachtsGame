const game = document.getElementById("game");
const player = document.getElementById("player");
const items = document.getElementById("items");
const scoreValue = document.getElementById("scoreValue");
const finalScore = document.getElementById("finalScore");
const lives = document.querySelectorAll(".life");
const startScreen = document.getElementById("startScreen");
const gameOverScreen = document.getElementById("gameOverScreen");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const musicBtn = document.getElementById("musicBtn");

const ITEM_HEIGHT = 64;
const FREEZE_TIME = 500;
const MELODY = [
    [329.63, 1], [329.63, 1], [329.63, 2],
    [329.63, 1], [329.63, 1], [329.63, 2],
    [329.63, 1], [392.0, 1], [261.63, 1.5], [293.66, 0.5], [329.63, 4],
    [349.23, 1], [349.23, 1], [349.23, 1.5], [349.23, 0.5],
    [349.23, 1], [329.63, 1], [329.63, 1], [329.63, 0.5], [329.63, 0.5],
    [329.63, 1], [293.66, 1], [293.66, 1], [329.63, 1], [293.66, 2], [392.0, 2],
    [0, 2]
];

let score = 0;
let livesLeft = 3;
let frozen = false;
let running = false;
let paused = false;
let spawnTimer = null;
let freezeTimer = null;
let musicTimer = null;
let musicIndex = 0;
let musicOn = true;
let audioCtx = null;

function movePlayer(clientX) {
    if (frozen || !running) return;
    const rect = game.getBoundingClientRect();
    const maxX = game.offsetWidth - player.offsetWidth;
    let x = clientX - rect.left - player.offsetWidth / 2;
    if (x < 0) x = 0;
    if (x > maxX) x = maxX;
    player.style.left = x + "px";
}

game.addEventListener("pointerdown", (event) => {
    movePlayer(event.clientX);
});

game.addEventListener("pointermove", (event) => {
    movePlayer(event.clientX);
});

function tone(freq, duration, type = "square", volume = 0.08, delay = 0) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration);
}

function sweep(from, to, duration, type = "sawtooth", volume = 0.08) {
    if (!audioCtx) return;
    const t = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + duration);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + duration);
}

function playCatchSound() {
    tone(660, 0.1, "square", 0.07);
    tone(880, 0.14, "square", 0.07, 0.08);
}

function playMissSound() {
    sweep(300, 150, 0.2, "triangle", 0.1);
}

function playFreezeSound() {
    sweep(1800, 400, 0.45, "sine", 0.1);
    tone(1400, 0.2, "triangle", 0.05, 0.1);
}

function playEvilSound() {
    sweep(180, 60, 0.4, "sawtooth", 0.12);
}

function playGameOverSound() {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, "triangle", 0.1, i * 0.25));
}

function playMusic() {
    if (!musicOn || !running || paused) return;
    const [freq, beats] = MELODY[musicIndex];
    if (freq) tone(freq, beats * 0.22, "triangle", 0.06);
    musicIndex = (musicIndex + 1) % MELODY.length;
    musicTimer = setTimeout(playMusic, beats * 250);
}

function stopMusic() {
    clearTimeout(musicTimer);
    musicTimer = null;
}

function toggleMusic() {
    musicOn = !musicOn;
    musicBtn.classList.toggle("off", !musicOn);
    if (musicOn && running && !musicTimer) playMusic();
    if (!musicOn) stopMusic();
}

function showPop(x, y, text, kind) {
    const pop = document.createElement("div");
    pop.className = "pop " + kind;
    pop.textContent = text;
    pop.style.left = x + "px";
    pop.style.top = y + "px";
    game.appendChild(pop);
    pop.addEventListener("animationend", () => pop.remove());
}

function showFlakes(x, y) {
    for (let i = 0; i < 8; i++) {
        const flake = document.createElement("div");
        flake.className = "flake";
        flake.style.left = x + "px";
        flake.style.top = y + "px";
        flake.style.setProperty("--dx", Math.random() * 80 - 40 + "px");
        flake.style.setProperty("--dy", -Math.random() * 60 - 10 + "px");
        game.appendChild(flake);
        flake.addEventListener("animationend", () => flake.remove());
    }
}

function bumpPlayer() {
    player.classList.remove("bump");
    void player.offsetWidth;
    player.classList.add("bump");
}

function shakeGame() {
    game.classList.remove("shake");
    void game.offsetWidth;
    game.classList.add("shake");
}

function updateScore() {
    scoreValue.textContent = score;
}

function addScore() {
    score++;
    updateScore();
}

function loseScore() {
    if (score > 0) score--;
    updateScore();
}

function loseLife() {
    if (livesLeft <= 0) return;
    livesLeft--;
    lives[livesLeft].classList.add("lost");
    shakeGame();
    if (livesLeft === 0) endGame();
}

function freezePlayer() {
    frozen = true;
    player.classList.add("frozen");
    clearTimeout(freezeTimer);
    freezeTimer = setTimeout(() => {
        frozen = false;
        player.classList.remove("frozen");
    }, FREEZE_TIME);
}

function requestWakeLock() {
    if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => { });
}

function enterMobileMode() {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    const el = document.documentElement;
    if (el.requestFullscreen) el.requestFullscreen().catch(() => { });
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock("portrait").catch(() => { });
    requestWakeLock();
}

function onCatch(type, x, y) {
    bumpPlayer();
    if (type === "cola") {
        addScore();
        playCatchSound();
        showPop(x, y, "+1", "good");
        showFlakes(x, y);
    } else if (type === "freeze") {
        freezePlayer();
        playFreezeSound();
        showPop(x, y, "Eingefroren!", "ice");
        showFlakes(x, y);
    } else {
        playEvilSound();
        showPop(x, y, "-1 Leben", "bad");
        loseLife();
    }
}

function onMiss(type, x) {
    if (type !== "cola") return;
    loseScore();
    playMissSound();
    showPop(x, game.offsetHeight - 120, "-1", "bad");
}

function pickType() {
    const r = Math.random();
    if (r < 0.65) return { type: "cola", cls: "cola" };
    if (r < 0.82) return { type: "freeze", cls: Math.random() < 0.5 ? "freeze-can" : "freeze-bottle" };
    return { type: "evil", cls: "evil" };
}

function currentSpeed() {
    return Math.min(4 + score * 0.12, 11);
}

function currentSpawnDelay() {
    return Math.max(450, 1000 - score * 12);
}

function spawnItem() {
    const { type, cls } = pickType();
    const item = document.createElement("div");
    item.classList.add("item", cls);
    item.style.left = Math.random() * (game.offsetWidth - 50) + "px";
    item.style.top = -ITEM_HEIGHT + "px";
    items.appendChild(item);
    moveItem(item, type);
}

function moveItem(item, type) {
    let y = -ITEM_HEIGHT;
    const speed = currentSpeed();

    const interval = setInterval(() => {
        if (!running || !item.isConnected) {
            item.remove();
            clearInterval(interval);
            return;
        }
        if (paused) return;

        y += speed;
        item.style.top = y + "px";

        const itemRect = item.getBoundingClientRect();
        const playerRect = player.getBoundingClientRect();
        const gameRect = game.getBoundingClientRect();
        const centerX = itemRect.left - gameRect.left + itemRect.width / 2;
        const centerY = itemRect.top - gameRect.top + itemRect.height / 2;

        if (
            itemRect.left < playerRect.right - 15 &&
            itemRect.right > playerRect.left + 15 &&
            itemRect.top < playerRect.bottom &&
            itemRect.bottom > playerRect.top + 10
        ) {
            item.remove();
            clearInterval(interval);
            onCatch(type, centerX, centerY);
            return;
        }

        if (y > game.offsetHeight) {
            item.remove();
            clearInterval(interval);
            onMiss(type, centerX);
        }
    }, 20);
}

function scheduleSpawn() {
    spawnTimer = setTimeout(() => {
        if (!running) return;
        spawnItem();
        scheduleSpawn();
    }, currentSpawnDelay());
}

function resetGame() {
    score = 0;
    livesLeft = 3;
    frozen = false;
    clearTimeout(freezeTimer);
    player.classList.remove("frozen");
    updateScore();
    lives.forEach((life) => life.classList.remove("lost"));
    items.innerHTML = "";
    player.style.left = "calc(50% - " + player.offsetWidth / 2 + "px)";
}

function startGame() {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
    resetGame();
    paused = false;
    enterMobileMode();
    startScreen.classList.add("hidden");
    gameOverScreen.classList.add("hidden");
    running = true;
    musicIndex = 0;
    stopMusic();
    playMusic();
    scheduleSpawn();
}

function endGame() {
    running = false;
    clearTimeout(spawnTimer);
    stopMusic();
    playGameOverSound();
    items.innerHTML = "";
    finalScore.textContent = score;
    gameOverScreen.classList.remove("hidden");
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);
musicBtn.addEventListener("click", toggleMusic);

document.addEventListener("visibilitychange", () => {
    if (!running) return;
    if (document.hidden) {
        paused = true;
        clearTimeout(spawnTimer);
        stopMusic();
    } else if (paused) {
        paused = false;
        if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();
        scheduleSpawn();
        playMusic();
        requestWakeLock();
    }
});