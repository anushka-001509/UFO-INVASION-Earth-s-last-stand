const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// UI Elements
const scoreVal = document.getElementById('score-val');
const levelVal = document.getElementById('level-val');
const starCount = document.getElementById('star-count');
const finalScore = document.getElementById('final-score');
const homeScreen = document.getElementById('home-screen');
const celebrationScreen = document.getElementById('celebration-screen');
const gameOverScreen = document.getElementById('game-over-screen');
const startBtn = document.getElementById('start-btn');
const nextBtn = document.getElementById('next-btn');
const restartBtn = document.getElementById('restart-btn');

// Game Control States
let gameActive = false;
let score = 0;
let currentLevelIndex = 0; // 0 = Trial, 1 = Lvl 1, ..., 10 = Lvl 10
let starsCollected = 0;
let levelTimer = 0;

// Game Entities
let player;
let ufos = [];
let starsBackground = [];
let particles = []; // For party poppers
let keys = { ArrowLeft: false, ArrowRight: false };
let spawnTimer = 0;

// Dynamic Level Configuration
// Trial level is easy and short. Levels 1-10 ramp up speed, density, and duration.
const levels = [
    { name: "TRIAL", duration: 450, spawnRate: 80, speedModifier: 2.5 },
    { name: "LEVEL 1", duration: 900, spawnRate: 70, speedModifier: 3.0 },
    { name: "LEVEL 2", duration: 1000, spawnRate: 65, speedModifier: 3.4 },
    { name: "LEVEL 3", duration: 1100, spawnRate: 60, speedModifier: 3.8 },
    { name: "LEVEL 4", duration: 1200, spawnRate: 55, speedModifier: 4.2 },
    { name: "LEVEL 5", duration: 1300, spawnRate: 50, speedModifier: 4.6 },
    { name: "LEVEL 6", duration: 1400, spawnRate: 45, speedModifier: 5.0 },
    { name: "LEVEL 7", duration: 1500, spawnRate: 40, speedModifier: 5.4 },
    { name: "LEVEL 8", duration: 1600, spawnRate: 35, speedModifier: 5.8 },
    { name: "LEVEL 9", duration: 1700, spawnRate: 32, speedModifier: 6.2 },
    { name: "LEVEL 10", duration: 2000, spawnRate: 28, speedModifier: 7.0 }
];

// --- RETRO SYNTH AUDIO ENGINE (Web Audio API) ---
let audioCtx = null;
let synthInterval = null;

function initAudio() {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
}

function playDramaticMusic() {
    initAudio();
    if (synthInterval) clearInterval(synthInterval);

    let step = 0;
    // Retro synth dark bassline rhythm
    const bassline = [110, 110, 130, 110, 146, 146, 130, 165]; 

    synthInterval = setInterval(() => {
        if (!gameActive) return;
        
        let osc = audioCtx.createOscillator();
        let gain = audioCtx.createGain();
        
        // Retro sawtooth wave
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(bassline[step % bassline.length], audioCtx.currentTime);
        
        // Lowpass filter for a heavier, dramatic atmosphere
        let filter = audioCtx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(400, audioCtx.currentTime);

        gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start();
        osc.stop(audioCtx.currentTime + 0.25);
        
        step++;
    }, 250); 
}

function stopMusic() {
    if (synthInterval) {
        clearInterval(synthInterval);
        synthInterval = null;
    }
}

function playSound(type) {
    if (!audioCtx) return;
    let osc = audioCtx.createOscillator();
    let gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);

    if (type === 'explosion') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(200, audioCtx.currentTime);
        osc.frequency.linearRampToValueAtTime(40, audioCtx.currentTime + 0.5);
        gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
        osc.start(); osc.stop(audioCtx.currentTime + 0.5);
    } else if (type === 'victory') {
        // Upward arpeggio
        let notes = [261.6, 329.6, 392.0, 523.3];
        notes.forEach((note, index) => {
            let o = audioCtx.createOscillator();
            let g = audioCtx.createGain();
            o.type = 'square';
            o.frequency.setValueAtTime(note, audioCtx.currentTime + index * 0.1);
            g.gain.setValueAtTime(0.1, audioCtx.currentTime + index * 0.1);
            g.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + index * 0.1 + 0.2);
            o.connect(g); g.connect(audioCtx.destination);
            o.start(audioCtx.currentTime + index * 0.1);
            o.stop(audioCtx.currentTime + index * 0.1 + 0.2);
        });
    }
}

// --- GAME SYSTEM OBJECTS ---
// Ambient Space Background
for (let i = 0; i < 35; i++) {
    starsBackground.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: Math.random() * 2,
        speed: Math.random() * 1.5 + 0.5
    });
}

class PlayerShip {
    constructor() {
        this.width = 36;
        this.height = 28;
        this.x = canvas.width / 2 - this.width / 2;
        this.y = canvas.height - 60;
        this.speed = 6;
    }
    draw() {
        ctx.fillStyle = '#00ffff';
        ctx.shadowBlur = 12;
        ctx.shadowColor = '#00ffff';
        ctx.beginPath();
        ctx.moveTo(this.x + this.width / 2, this.y);
        ctx.lineTo(this.x, this.y + this.height);
        ctx.lineTo(this.x + this.width / 4, this.y + this.height * 0.8);
        ctx.lineTo(this.x + (this.width * 3) / 4, this.y + this.height * 0.8);
        ctx.lineTo(this.x + this.width, this.y + this.height);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
    }
    update() {
        if (keys.ArrowLeft && this.x > 0) this.x -= this.speed;
        if (keys.ArrowRight && this.x < canvas.width - this.width) this.x += this.speed;
    }
}

class EnemyUFO {
    constructor(speedMod) {
        this.width = 46;
        this.height = 22;
        this.x = Math.random() * (canvas.width - this.width);
        this.y = -this.height;
        this.speed = speedMod + Math.random() * 2;
        this.color = Math.random() > 0.5 ? '#ff007f' : '#b026ff';
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.shadowBlur = 8;
        ctx.shadowColor = this.color;
        ctx.beginPath();
        ctx.ellipse(this.x + this.width / 2, this.y + this.height / 2, this.width / 2, this.height / 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(this.x + this.width / 2, this.y + this.height / 2.5, this.width / 5, Math.PI, 0);
        ctx.fill();
        ctx.shadowBlur = 0;
    }
    update() {
        this.y += this.speed;
    }
}

// Particle Class for Party Popper Explosion
class PartyParticle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 4 + 3;
        this.color = `hsl(${Math.random() * 360}, 100%, 60%)`;
        this.angle = Math.random() * Math.PI * 2;
        this.speed = Math.random() * 6 + 4;
        this.friction = 0.95;
        this.gravity = 0.15;
        this.alpha = 1;
        this.decay = Math.random() * 0.015 + 0.01;
    }
    update() {
        this.speed *= this.friction;
        this.x += Math.cos(this.angle) * this.speed;
        this.y += Math.sin(this.angle) * this.speed + this.gravity;
        this.alpha -= this.decay;
    }
    draw() {
        ctx.save();
        ctx.globalAlpha = this.alpha;
        ctx.fillStyle = this.color;
        ctx.fillRect(this.x, this.y, this.size, this.size);
        ctx.restore();
    }
}

// --- ENGINE CONTROLS ---
window.addEventListener('keydown', (e) => { if (e.key in keys) keys[e.key] = true; });
window.addEventListener('keyup', (e) => { if (e.key in keys) keys[e.key] = false; });

function checkCollision(rect1, rect2) {
    return rect1.x < rect2.x + rect2.width &&
           rect1.x + rect1.width > rect2.x &&
           rect1.y < rect2.y + rect2.height &&
           rect1.y + rect1.height > rect2.y;
}

function updateStarsAndBarriers() {
    ctx.fillStyle = '#ffffff';
    starsBackground.forEach(star => {
        ctx.fillRect(star.x, star.y, star.size, star.size);
        star.y += star.speed;
        if (star.y > canvas.height) { star.y = 0; star.x = Math.random() * canvas.width; }
    });
}

function renderStarsInventory() {
    let systemString = "";
    for (let i = 0; i < 11; i++) {
        if (i < starsCollected) {
            systemString += "⭐";
        } else {
            systemString += "🔳";
        }
    }
    starCount.innerText = systemString;
}

// Trigger party popper visual FX from bottom corners
function triggerPartyPoppers() {
    particles = [];
    // Left popper shoots up-right, Right popper shoots up-left
    for (let i = 0; i < 80; i++) {
        let pLeft = new PartyParticle(0, canvas.height);
        pLeft.angle = -Math.random() * (Math.PI / 3); // Angle upwards right
        particles.push(pLeft);

        let pRight = new PartyParticle(canvas.width, canvas.height);
        pRight.angle = -Math.PI + Math.random() * (Math.PI / 3); // Angle upwards left
        particles.push(pRight);
    }
}

// --- GAME LOOP ---
function gameLoop() {
    if (!gameActive) {
        // Loop celebration particle effects even if game simulation is paused
        if (celebrationScreen.classList.contains('hidden') === false && particles.length > 0) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            updateStarsAndBarriers();
            for (let i = particles.length - 1; i >= 0; i--) {
                particles[i].update();
                particles[i].draw();
                if (particles[i].alpha <= 0) particles.splice(i, 1);
            }
            requestAnimationFrame(gameLoop);
        }
        return;
    }

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    updateStarsAndBarriers();

    player.update();
    player.draw();

    // Spawn Mechanics based on current configuration profile
    let currentLvl = levels[currentLevelIndex];
    spawnTimer++;
    if (spawnTimer >= currentLvl.spawnRate) {
        ufos.push(new EnemyUFO(currentLvl.speedModifier));
        spawnTimer = 0;
    }

    // Process Enemy Entities
    for (let i = ufos.length - 1; i >= 0; i--) {
        ufos[i].update();
        ufos[i].draw();

        if (ufos[i].y > canvas.height) {
            ufos.splice(i, 1);
            score += 10;
            scoreVal.innerText = score;
            continue;
        }

        if (checkCollision(player, ufos[i])) {
            triggerGameOver();
        }
    }

    // Level progression clock
    levelTimer++;
    
    // Draw Level progress structural visual line indicator at the top
    ctx.fillStyle = "rgba(0, 255, 255, 0.3)";
    ctx.fillRect(0, 0, canvas.width, 4);
    ctx.fillStyle = "#00ffff";
    ctx.fillRect(0, 0, canvas.width * (levelTimer / currentLvl.duration), 4);

    if (levelTimer >= currentLvl.duration) {
        triggerLevelComplete();
    } else {
        requestAnimationFrame(gameLoop);
    }
}

// --- STATE REDIRECTION ACTIONS ---
function startSequence() {
    initAudio();
    homeScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    celebrationScreen.classList.add('hidden');
    
    levelVal.innerText = levels[currentLevelIndex].name;
    renderStarsInventory();
    
    levelTimer = 0;
    spawnTimer = 0;
    ufos = [];
    player = new PlayerShip();
    
    gameActive = true;
    playDramaticMusic();
    gameLoop();
}

function triggerLevelComplete() {
    gameActive = false;
    stopMusic();
    playSound('victory');
    starsCollected++;
    renderStarsInventory();
    
    // Setup next interface element text strings
    if(levels[currentLevelIndex].name === "TRIAL") {
        document.getElementById('celebration-text').innerText = "Trial Passed! Ready for Core Missions?";
    } else {
        document.getElementById('celebration-text').innerText = `You secured Star #${starsCollected - 1}!`;
    }

    celebrationScreen.classList.remove('hidden');
    triggerPartyPoppers();
    gameLoop(); // runs particle rendering pass loop
}

function triggerGameOver() {
    gameActive = false;
    stopMusic();
    playSound('explosion');
    finalScore.innerText = score;
    gameOverScreen.classList.remove('hidden');
}

// Interaction Event Hooks
startBtn.addEventListener('click', () => {
    currentLevelIndex = 0;
    score = 0;
    starsCollected = 0;
    scoreVal.innerText = score;
    startSequence();
});

nextBtn.addEventListener('click', () => {
    if (currentLevelIndex < levels.length - 1) {
        currentLevelIndex++;
        startSequence();
    } else {
        // Game fully beat
        celebrationScreen.classList.add('hidden');
        homeScreen.classList.remove('hidden');
        document.querySelector('.title-glow').innerText = "VICTORY TOTAL!";
        document.querySelector('.subtitle').innerText = "YOU DEFEATED THE INVASION FORCE!";
    }
});

restartBtn.addEventListener('click', () => {
    score = 0;
    starsCollected = 0;
    currentLevelIndex = 0;
    scoreVal.innerText = score;
    startSequence();
});