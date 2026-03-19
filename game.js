// ============================================================
// Doodle Jump Clone
// ============================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

// Game dimensions
const GAME_WIDTH = 400;
const GAME_HEIGHT = 600;
canvas.width = GAME_WIDTH;
canvas.height = GAME_HEIGHT;

// Physics
const GRAVITY = 0.5;
const JUMP_VELOCITY = -12;
const SPRING_VELOCITY = -18;
const SPRING_BOOTS_VELOCITY = -26;
const ROCKET_VELOCITY = -3.5;     // constant upward thrust per frame
const ROCKET_DURATION = 80;        // frames of rocket boost
const TRAMPOLINE_VELOCITY = -28;
const MOVE_SPEED = 6;

// Reachability constants (derived from physics)
// Max jump height = v^2 / (2*g) = 144 / 1 = 144px
// Jump duration (up) = v/g = 24 frames, full arc = 48 frames
// Horizontal reach in a full jump = MOVE_SPEED * 48 = 288px (plus screen wrap)
const MAX_JUMP_HEIGHT = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY); // 144
const SAFE_VERTICAL_GAP = MAX_JUMP_HEIGHT * 0.75; // 108 - comfortable max gap
const MAX_HORIZONTAL_REACH = 280; // practical horizontal reach during one jump

// Platform settings
const PLATFORM_WIDTH = 70;
const PLATFORM_HEIGHT = 15;
const PLATFORM_COUNT = 8;
const MIN_PLATFORM_GAP = 45;
const MAX_PLATFORM_GAP = 85;

// Game state
let gameState = 'start'; // start, playing, gameover
let score = 0;
let highScore = parseInt(localStorage.getItem('doodleJumpHighScore')) || 0;
let platforms = [];
let springs = [];
let powerUps = [];   // spring boots, rocket packs, trampolines on platforms
let doodler = null;
let keys = {};
let cameraY = 0;
let backgroundGridOffset = 0;

// ============================================================
// Doodler (Player)
// ============================================================
class Doodler {
    constructor() {
        this.width = 40;
        this.height = 40;
        this.x = GAME_WIDTH / 2 - this.width / 2;
        this.y = GAME_HEIGHT - 100;
        this.vx = 0;
        this.vy = 0;
        this.direction = 1; // 1 = right, -1 = left

        // Power-up state
        this.hasSpringBoots = false;
        this.springBootsJumps = 0;        // jumps remaining with spring boots
        this.rocketActive = false;
        this.rocketTimer = 0;

        // Flip animation
        this.flipAngle = 0;       // current rotation in radians
        this.flipping = false;
        this.flipSpeed = 0;
    }

    update() {
        // Horizontal movement
        if (keys['ArrowLeft'] || keys['KeyA']) {
            this.vx = -MOVE_SPEED;
            this.direction = -1;
        } else if (keys['ArrowRight'] || keys['KeyD']) {
            this.vx = MOVE_SPEED;
            this.direction = 1;
        } else {
            this.vx *= 0.8;
        }

        // Rocket pack override: constant upward thrust, reduced gravity
        if (this.rocketActive) {
            this.rocketTimer--;
            this.vy += GRAVITY * 0.3;
            this.vy += ROCKET_VELOCITY;
            this.vy = Math.max(this.vy, -18); // cap upward speed
            if (this.rocketTimer <= 0) {
                this.rocketActive = false;
            }
        } else {
            this.vy += GRAVITY;
        }

        this.x += this.vx;
        this.y += this.vy;

        // Screen wrapping
        if (this.x + this.width < 0) {
            this.x = GAME_WIDTH;
        } else if (this.x > GAME_WIDTH) {
            this.x = -this.width;
        }

        // Flip animation
        if (this.flipping) {
            this.flipAngle += this.flipSpeed;
            if (this.flipAngle >= Math.PI * 2) {
                this.flipAngle = 0;
                this.flipping = false;
            }
        }
    }

    startFlip() {
        this.flipping = true;
        this.flipAngle = 0;
        this.flipSpeed = Math.PI * 2 / 30; // full rotation over ~30 frames
    }

    activateRocket() {
        this.rocketActive = true;
        this.rocketTimer = ROCKET_DURATION;
        this.vy = -10;
    }

    activateSpringBoots() {
        this.hasSpringBoots = true;
        this.springBootsJumps = 5;
    }

    draw() {
        const screenY = this.y - cameraY;
        const cx = this.x + this.width / 2;
        const cy = screenY + this.height / 2;

        ctx.save();
        if (this.flipping) {
            ctx.translate(cx, cy);
            ctx.rotate(this.flipAngle);
            ctx.translate(-cx, -cy);
        }

        // Rocket flame effect
        if (this.rocketActive) {
            const flicker = Math.random() * 6;
            ctx.fillStyle = '#ff6600';
            ctx.beginPath();
            ctx.moveTo(cx - 8, screenY + this.height);
            ctx.lineTo(cx, screenY + this.height + 15 + flicker);
            ctx.lineTo(cx + 8, screenY + this.height);
            ctx.fill();
            ctx.fillStyle = '#ffcc00';
            ctx.beginPath();
            ctx.moveTo(cx - 4, screenY + this.height);
            ctx.lineTo(cx, screenY + this.height + 8 + flicker * 0.5);
            ctx.lineTo(cx + 4, screenY + this.height);
            ctx.fill();
        }

        // Body (green rounded rectangle)
        ctx.fillStyle = '#4a8c3f';
        roundRect(ctx, this.x + 4, screenY + 8, this.width - 8, this.height - 8, 8);
        ctx.fill();

        // Rocket pack on back
        if (this.rocketActive) {
            const packX = this.direction === 1 ? this.x - 4 : this.x + this.width - 8;
            ctx.fillStyle = '#666';
            roundRect(ctx, packX, screenY + 10, 10, 18, 3);
            ctx.fill();
            ctx.fillStyle = '#c0392b';
            roundRect(ctx, packX + 1, screenY + 12, 8, 6, 2);
            ctx.fill();
        }

        // Face
        ctx.fillStyle = '#e8d5b7';
        roundRect(ctx, this.x + 8, screenY + 4, this.width - 16, this.height - 14, 10);
        ctx.fill();

        // Eyes
        const eyeOffsetX = this.direction === 1 ? 4 : -4;
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(cx - 6 + eyeOffsetX, screenY + 14, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 6 + eyeOffsetX, screenY + 14, 3, 0, Math.PI * 2);
        ctx.fill();

        // Pupils
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(cx - 5 + eyeOffsetX, screenY + 13, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 7 + eyeOffsetX, screenY + 13, 1, 0, Math.PI * 2);
        ctx.fill();

        // Nose / mouth
        ctx.fillStyle = '#4a8c3f';
        ctx.beginPath();
        ctx.arc(cx + eyeOffsetX, screenY + 20, 3, 0, Math.PI * 2);
        ctx.fill();

        // Feet — spring boots or normal
        if (this.hasSpringBoots && this.springBootsJumps > 0) {
            // Spring boots: coiled boots
            ctx.fillStyle = '#e74c3c';
            roundRect(ctx, this.x + 2, screenY + this.height - 10, 14, 10, 3);
            ctx.fill();
            roundRect(ctx, this.x + this.width - 16, screenY + this.height - 10, 14, 10, 3);
            ctx.fill();
            // Coil marks
            ctx.strokeStyle = '#c0392b';
            ctx.lineWidth = 1;
            for (let i = 0; i < 2; i++) {
                const bx = i === 0 ? this.x + 5 : this.x + this.width - 13;
                ctx.beginPath();
                ctx.moveTo(bx, screenY + this.height - 7);
                ctx.lineTo(bx + 8, screenY + this.height - 4);
                ctx.moveTo(bx, screenY + this.height - 3);
                ctx.lineTo(bx + 8, screenY + this.height);
                ctx.stroke();
            }
        } else {
            ctx.fillStyle = '#4a8c3f';
            roundRect(ctx, this.x + 4, screenY + this.height - 8, 12, 8, 4);
            ctx.fill();
            roundRect(ctx, this.x + this.width - 16, screenY + this.height - 8, 12, 8, 4);
            ctx.fill();
        }

        ctx.restore();
    }

    get bottom() {
        return this.y + this.height;
    }

    get centerX() {
        return this.x + this.width / 2;
    }
}

// ============================================================
// Platforms
// ============================================================
class Platform {
    constructor(x, y, type) {
        this.x = x;
        this.y = y;
        this.width = PLATFORM_WIDTH;
        this.height = PLATFORM_HEIGHT;
        this.type = type; // 'normal', 'breakable', 'moving'
        this.broken = false;
        this.breakTimer = 0;

        // Moving platform properties
        this.moveSpeed = (Math.random() > 0.5 ? 1 : -1) * (1.5 + Math.random());
        this.originalX = x;
    }

    update() {
        if (this.type === 'moving') {
            this.x += this.moveSpeed;
            if (this.x <= 0 || this.x + this.width >= GAME_WIDTH) {
                this.moveSpeed *= -1;
            }
        }
        if (this.broken) {
            this.breakTimer++;
            this.y += this.breakTimer * 2;
        }
    }

    draw() {
        const screenY = this.y - cameraY;
        if (screenY < -20 || screenY > GAME_HEIGHT + 20) return;

        if (this.broken) {
            ctx.globalAlpha = Math.max(0, 1 - this.breakTimer / 10);
        }

        if (this.type === 'normal') {
            ctx.fillStyle = '#4a8c3f';
            roundRect(ctx, this.x, screenY, this.width, this.height, 5);
            ctx.fill();
            // Top highlight
            ctx.fillStyle = '#5da84f';
            roundRect(ctx, this.x + 2, screenY + 1, this.width - 4, this.height / 2, 4);
            ctx.fill();
        } else if (this.type === 'breakable') {
            ctx.fillStyle = '#a0522d';
            roundRect(ctx, this.x, screenY, this.width, this.height, 5);
            ctx.fill();
            // Cracks
            ctx.strokeStyle = '#704020';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(this.x + 15, screenY + 3);
            ctx.lineTo(this.x + 25, screenY + this.height - 3);
            ctx.moveTo(this.x + 40, screenY + 2);
            ctx.lineTo(this.x + 50, screenY + this.height - 4);
            ctx.stroke();
        } else if (this.type === 'moving') {
            ctx.fillStyle = '#4a90d9';
            roundRect(ctx, this.x, screenY, this.width, this.height, 5);
            ctx.fill();
            ctx.fillStyle = '#6aaced';
            roundRect(ctx, this.x + 2, screenY + 1, this.width - 4, this.height / 2, 4);
            ctx.fill();
            // Arrow indicators
            ctx.fillStyle = 'rgba(255,255,255,0.5)';
            ctx.font = '10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('< >', this.x + this.width / 2, screenY + 11);
        }

        ctx.globalAlpha = 1;
    }
}

// ============================================================
// Springs
// ============================================================
class Spring {
    constructor(platform) {
        this.width = 14;
        this.height = 12;
        this.platform = platform;
        this.x = platform.x + platform.width / 2 - this.width / 2;
        this.y = platform.y - this.height;
        this.compressed = false;
        this.timer = 0;
    }

    update() {
        this.x = this.platform.x + this.platform.width / 2 - this.width / 2;
        this.y = this.platform.y - this.height;
        if (this.compressed) {
            this.timer++;
            if (this.timer > 5) {
                this.compressed = false;
                this.timer = 0;
            }
        }
    }

    draw() {
        const screenY = this.y - cameraY;
        if (screenY < -20 || screenY > GAME_HEIGHT + 20) return;

        const h = this.compressed ? this.height / 2 : this.height;
        const drawY = this.compressed ? screenY + this.height / 2 : screenY;

        // Spring coil
        ctx.strokeStyle = '#888';
        ctx.lineWidth = 2;
        const segments = 4;
        const segH = h / segments;
        for (let i = 0; i < segments; i++) {
            ctx.beginPath();
            ctx.moveTo(this.x + 2, drawY + i * segH);
            ctx.lineTo(this.x + this.width - 2, drawY + i * segH + segH / 2);
            ctx.lineTo(this.x + 2, drawY + (i + 1) * segH);
            ctx.stroke();
        }
        // Top cap
        ctx.fillStyle = '#c0392b';
        roundRect(ctx, this.x - 1, drawY - 3, this.width + 2, 6, 3);
        ctx.fill();
    }
}

// ============================================================
// Power-Ups (on platforms)
// ============================================================
class PowerUp {
    constructor(platform, type) {
        this.platform = platform;
        this.type = type; // 'springBoots', 'rocketPack', 'trampoline'
        this.collected = false;
        this.bobOffset = Math.random() * Math.PI * 2;

        if (type === 'trampoline') {
            this.width = 40;
            this.height = 10;
        } else {
            this.width = 20;
            this.height = 20;
        }
    }

    get x() {
        return this.platform.x + this.platform.width / 2 - this.width / 2;
    }

    get y() {
        if (this.type === 'trampoline') {
            return this.platform.y - this.height;
        }
        // Float above the platform with a gentle bob
        const bob = Math.sin(Date.now() / 300 + this.bobOffset) * 3;
        return this.platform.y - this.height - 8 + bob;
    }

    update() {}

    draw() {
        if (this.collected) return;
        const screenY = this.y - cameraY;
        const screenX = this.x;
        if (screenY < -30 || screenY > GAME_HEIGHT + 30) return;

        if (this.type === 'springBoots') {
            // Red boots with springs
            ctx.fillStyle = '#e74c3c';
            roundRect(ctx, screenX, screenY + 8, 8, 12, 2);
            ctx.fill();
            roundRect(ctx, screenX + 12, screenY + 8, 8, 12, 2);
            ctx.fill();
            // Spring coils under boots
            ctx.strokeStyle = '#aaa';
            ctx.lineWidth = 1.5;
            for (let i = 0; i < 2; i++) {
                const bx = screenX + (i === 0 ? 2 : 14);
                ctx.beginPath();
                ctx.moveTo(bx, screenY + 6);
                ctx.lineTo(bx + 4, screenY + 3);
                ctx.lineTo(bx, screenY);
                ctx.stroke();
            }
        } else if (this.type === 'rocketPack') {
            // Jetpack
            ctx.fillStyle = '#555';
            roundRect(ctx, screenX + 2, screenY, 16, 18, 4);
            ctx.fill();
            // Red tank
            ctx.fillStyle = '#c0392b';
            roundRect(ctx, screenX + 5, screenY + 3, 10, 8, 3);
            ctx.fill();
            // Nozzle
            ctx.fillStyle = '#888';
            ctx.fillRect(screenX + 7, screenY + 14, 6, 4);
            // Flame
            ctx.fillStyle = '#ff9900';
            ctx.beginPath();
            ctx.moveTo(screenX + 7, screenY + 18);
            ctx.lineTo(screenX + 10, screenY + 24);
            ctx.lineTo(screenX + 13, screenY + 18);
            ctx.fill();
        } else if (this.type === 'trampoline') {
            // Trampoline: a wide bouncy surface
            ctx.fillStyle = '#9b59b6';
            roundRect(ctx, screenX, screenY + 4, this.width, 6, 3);
            ctx.fill();
            // Legs
            ctx.strokeStyle = '#7d3c98';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(screenX + 4, screenY + 10);
            ctx.lineTo(screenX + 8, screenY + 16);
            ctx.moveTo(screenX + this.width - 4, screenY + 10);
            ctx.lineTo(screenX + this.width - 8, screenY + 16);
            ctx.stroke();
            // Fabric top
            ctx.fillStyle = '#e8a0f0';
            roundRect(ctx, screenX + 2, screenY + 2, this.width - 4, 4, 2);
            ctx.fill();
        }
    }
}

// ============================================================
// Utility
// ============================================================
function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
}

function randomRange(min, max) {
    return Math.random() * (max - min) + min;
}

// Difficulty scaling — ramps up every 1000 points, gets tough fast
function getDifficulty() {
    const tier = Math.min(Math.floor(score / 1000), 10); // 0-10 tiers
    const t = tier / 10; // 0.0 to 1.0

    return {
        // Gap between platforms: ramps aggressively
        minGap: MIN_PLATFORM_GAP + t * 25,                    // 45 → 70
        maxGap: SAFE_VERTICAL_GAP * (0.65 + t * 0.33),        // ~70 → ~106

        // Platform width shrinks noticeably
        platformWidth: PLATFORM_WIDTH - t * 20,                // 70 → 50

        // Moving platform chance and speed
        movingChance: 0.15 + t * 0.4,                         // 15% → 55%
        movingSpeedMin: 1.5 + t * 1.5,                        // 1.5 → 3.0
        movingSpeedMax: 2.5 + t * 2.5,                        // 2.5 → 5.0

        // Breakable platform chance
        breakableChance: 0.1 + t * 0.5,                       // 10% → 60%

        // Power-ups get rarer as difficulty increases
        powerUpMult: 1.0 - t * 0.5,                           // 1.0 → 0.5
    };
}

// ============================================================
// Game Init
// ============================================================
function initGame() {
    score = 0;
    cameraY = 0;
    platforms = [];
    springs = [];
    powerUps = [];
    doodler = new Doodler();

    // Always place a platform right under the player
    const startPlatform = new Platform(
        doodler.x - PLATFORM_WIDTH / 2 + doodler.width / 2,
        doodler.y + doodler.height + 5,
        'normal'
    );
    platforms.push(startPlatform);

    // Generate the initial screen of platforms using the reachable algorithm
    lastReliablePlatform = generatePlatformsAbove(startPlatform, cameraY - GAME_HEIGHT);
}

// Core generation: two-pass approach.
// Pass 1: lay down a guaranteed reachable chain of solid platforms.
// Pass 2: sprinkle breakable platforms between them as traps/decoration.
function generatePlatformsAbove(lastReliable, targetY) {
    const diff = getDifficulty();
    const solidChain = [];
    let lastSolid = lastReliable;
    let y = lastReliable.y;

    // Pass 1: generate the solid (reachable) chain
    while (y > targetY) {
        const gap = randomRange(diff.minGap, diff.maxGap);
        y -= gap;

        // Constrain X so the platform is reachable from the previous one.
        const prevCenter = lastSolid.x + PLATFORM_WIDTH / 2;
        const maxHorizForGap = Math.min(gap * 2.5, GAME_WIDTH * 0.6);
        let offset = randomRange(-maxHorizForGap, maxHorizForGap);

        // Pull toward center to prevent edge clustering
        const centerPull = (GAME_WIDTH / 2 - prevCenter) * 0.15;
        offset += centerPull;

        let newX = prevCenter + offset - PLATFORM_WIDTH / 2;
        newX = Math.max(5, Math.min(GAME_WIDTH - PLATFORM_WIDTH - 5, newX));

        const type = Math.random() < diff.movingChance ? 'moving' : 'normal';
        const platform = new Platform(newX, y, type);

        // Scale platform width with difficulty
        platform.width = diff.platformWidth;

        // Scale moving platform speed with difficulty
        if (type === 'moving') {
            platform.moveSpeed = (Math.random() > 0.5 ? 1 : -1) *
                randomRange(diff.movingSpeedMin, diff.movingSpeedMax);
        }

        platforms.push(platform);
        solidChain.push(platform);
        lastSolid = platform;

        // Rarely add springs or power-ups (gets rarer at higher difficulty)
        if (type === 'normal') {
            const itemRoll = Math.random();
            const pm = diff.powerUpMult;
            if (itemRoll < 0.06 * pm) {
                springs.push(new Spring(platform));
            } else if (itemRoll < 0.075 * pm) {
                powerUps.push(new PowerUp(platform, 'trampoline'));
            } else if (itemRoll < 0.09 * pm) {
                powerUps.push(new PowerUp(platform, 'springBoots'));
            } else if (itemRoll < 0.10 * pm) {
                powerUps.push(new PowerUp(platform, 'rocketPack'));
            }
        }
    }

    // Pass 2: sprinkle breakable platforms between solid ones as traps
    let prevSolidY = lastReliable.y;

    for (const solid of solidChain) {
        const gapBetween = prevSolidY - solid.y;

        // Only add a breakable if there's enough vertical space between solids
        if (gapBetween > 60 && Math.random() < diff.breakableChance) {
            const breakY = solid.y + randomRange(20, gapBetween * 0.6);
            const breakX = randomRange(5, GAME_WIDTH - PLATFORM_WIDTH - 5);
            platforms.push(new Platform(breakX, breakY, 'breakable'));
        }

        prevSolidY = solid.y;
    }

    return lastSolid;
}

// Track the highest reliable platform for continuous generation
let lastReliablePlatform = null;

// ============================================================
// Game Update
// ============================================================
function update() {
    if (gameState !== 'playing') return;

    doodler.update();

    // Collision (only when falling)
    if (doodler.vy >= 0) {
        let hitItem = false;

        // Check items FIRST (springs, power-ups) — they sit on top of platforms
        // so they must be tested before the platform underneath catches the collision.

        // Spring collision
        for (const spring of springs) {
            if (spring.platform.broken) continue;
            if (
                doodler.bottom >= spring.y &&
                doodler.bottom <= spring.y + spring.height + doodler.vy &&
                doodler.x + doodler.width > spring.x &&
                doodler.x < spring.x + spring.width
            ) {
                doodler.vy = SPRING_VELOCITY;
                doodler.y = spring.y - doodler.height;
                spring.compressed = true;
                hitItem = true;
                break;
            }
        }

        // Power-up collision
        if (!hitItem) {
            for (const pu of powerUps) {
                if (pu.collected || pu.platform.broken) continue;
                const puX = pu.x;
                const puY = pu.y;
                if (
                    doodler.bottom >= puY &&
                    doodler.bottom <= puY + pu.height + doodler.vy &&
                    doodler.x + doodler.width > puX &&
                    doodler.x < puX + pu.width
                ) {
                    pu.collected = true;
                    if (pu.type === 'springBoots') {
                        doodler.activateSpringBoots();
                        doodler.vy = SPRING_BOOTS_VELOCITY;
                        doodler.y = puY - doodler.height;
                    } else if (pu.type === 'rocketPack') {
                        doodler.activateRocket();
                    } else if (pu.type === 'trampoline') {
                        doodler.vy = TRAMPOLINE_VELOCITY;
                        doodler.y = puY - doodler.height;
                        doodler.startFlip();
                    }
                    hitItem = true;
                    break;
                }
            }
        }

        // Platform collision (only if no item was hit)
        if (!hitItem) {
            for (const platform of platforms) {
                if (platform.broken) continue;
                if (
                    doodler.bottom >= platform.y &&
                    doodler.bottom <= platform.y + platform.height + doodler.vy &&
                    doodler.x + doodler.width > platform.x + 5 &&
                    doodler.x < platform.x + platform.width - 5
                ) {
                    if (platform.type === 'breakable') {
                        platform.broken = true;
                    } else {
                        if (doodler.hasSpringBoots && doodler.springBootsJumps > 0) {
                            doodler.vy = SPRING_BOOTS_VELOCITY;
                            doodler.springBootsJumps--;
                            if (doodler.springBootsJumps <= 0) {
                                doodler.hasSpringBoots = false;
                            }
                        } else {
                            doodler.vy = JUMP_VELOCITY;
                        }
                        doodler.y = platform.y - doodler.height;
                    }
                    if (platform.type !== 'breakable') break;
                }
            }
        }
    }

    // Update platforms
    for (const platform of platforms) {
        platform.update();
    }
    for (const spring of springs) {
        spring.update();
    }
    for (const pu of powerUps) {
        pu.update();
    }

    // Camera follow (only moves up)
    const playerScreenY = doodler.y - cameraY;
    if (playerScreenY < GAME_HEIGHT * 0.4) {
        const newCameraY = doodler.y - GAME_HEIGHT * 0.4;
        if (newCameraY < cameraY) {
            cameraY = newCameraY;
        }
    }

    // Score based on height
    const newScore = Math.floor(-cameraY / 10);
    if (newScore > score) {
        score = newScore;
    }

    // Generate new platforms above using reachable chain
    if (!lastReliablePlatform) {
        // Find the highest solid platform as our chain anchor
        lastReliablePlatform = platforms
            .filter(p => p.type !== 'breakable' && !p.broken)
            .reduce((a, b) => a.y < b.y ? a : b, platforms[0]);
    }

    const highestPlatform = Math.min(...platforms.map(p => p.y));
    if (highestPlatform > cameraY - 100) {
        lastReliablePlatform = generatePlatformsAbove(
            lastReliablePlatform,
            cameraY - GAME_HEIGHT
        );
    }

    // Remove platforms that are far below screen
    platforms = platforms.filter(p => p.y - cameraY < GAME_HEIGHT + 200);
    springs = springs.filter(s => s.platform.y - cameraY < GAME_HEIGHT + 200);
    powerUps = powerUps.filter(p => !p.collected && p.platform.y - cameraY < GAME_HEIGHT + 200);

    // Game over check
    if (doodler.y - cameraY > GAME_HEIGHT + 50) {
        gameOver();
    }
}

// ============================================================
// Drawing
// ============================================================
function drawBackground() {
    // Parchment / graph paper background
    ctx.fillStyle = '#f8f1e1';
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Grid lines
    ctx.strokeStyle = 'rgba(200, 190, 170, 0.3)';
    ctx.lineWidth = 1;
    const gridSize = 30;
    const offsetY = (-cameraY * 0.3) % gridSize;

    for (let x = 0; x <= GAME_WIDTH; x += gridSize) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, GAME_HEIGHT);
        ctx.stroke();
    }
    for (let y = offsetY; y <= GAME_HEIGHT; y += gridSize) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(GAME_WIDTH, y);
        ctx.stroke();
    }
}

function drawHUD() {
    // Score
    ctx.fillStyle = '#333';
    ctx.font = 'bold 20px "Comic Sans MS", cursive';
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${score}`, 12, 30);

    // High score
    ctx.font = '14px "Comic Sans MS", cursive';
    ctx.fillStyle = '#888';
    ctx.fillText(`Best: ${Math.max(score, highScore)}`, 12, 50);

    // Difficulty tier
    const tier = Math.min(Math.floor(score / 1000), 10);
    if (tier > 0) {
        ctx.textAlign = 'right';
        ctx.font = 'bold 14px "Comic Sans MS", cursive';
        ctx.fillStyle = `hsl(${120 - tier * 12}, 70%, 45%)`;
        ctx.fillText(`Level ${tier}`, GAME_WIDTH - 12, 30);
    }
}

function draw() {
    drawBackground();

    // Draw platforms
    for (const platform of platforms) {
        platform.draw();
    }

    // Draw springs
    for (const spring of springs) {
        spring.draw();
    }

    // Draw power-ups
    for (const pu of powerUps) {
        pu.draw();
    }

    // Draw doodler
    if (doodler) {
        doodler.draw();
    }

    drawHUD();
}

// ============================================================
// Game State Management
// ============================================================
function startGame() {
    document.getElementById('startScreen').style.display = 'none';
    document.getElementById('gameOverScreen').style.display = 'none';
    initGame();
    gameState = 'playing';
}

function gameOver() {
    gameState = 'gameover';
    if (score > highScore) {
        highScore = score;
        localStorage.setItem('doodleJumpHighScore', highScore);
    }
    document.getElementById('finalScore').textContent = `Score: ${score}`;
    document.getElementById('gameOverScreen').style.display = 'flex';
}

// ============================================================
// Input
// ============================================================
document.addEventListener('keydown', (e) => {
    keys[e.code] = true;
    if (gameState === 'start') startGame();
    if (gameState === 'gameover' && e.code === 'Space') startGame();
});

document.addEventListener('keyup', (e) => {
    keys[e.code] = false;
});

document.getElementById('startBtn').addEventListener('click', startGame);
document.getElementById('restartBtn').addEventListener('click', startGame);

// Touch / tilt support for mobile
let touchStartX = null;
canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    touchStartX = e.touches[0].clientX;
});
canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    if (touchStartX !== null) {
        const touchX = e.touches[0].clientX;
        const diff = touchX - touchStartX;
        if (diff > 10) {
            keys['ArrowRight'] = true;
            keys['ArrowLeft'] = false;
        } else if (diff < -10) {
            keys['ArrowLeft'] = true;
            keys['ArrowRight'] = false;
        } else {
            keys['ArrowLeft'] = false;
            keys['ArrowRight'] = false;
        }
    }
});
canvas.addEventListener('touchend', () => {
    touchStartX = null;
    keys['ArrowLeft'] = false;
    keys['ArrowRight'] = false;
});

// Device orientation for mobile tilt
if (window.DeviceOrientationEvent) {
    window.addEventListener('deviceorientation', (e) => {
        if (gameState !== 'playing') return;
        const tilt = e.gamma; // -90 to 90
        if (tilt !== null) {
            if (tilt > 5) {
                keys['ArrowRight'] = true;
                keys['ArrowLeft'] = false;
            } else if (tilt < -5) {
                keys['ArrowLeft'] = true;
                keys['ArrowRight'] = false;
            } else {
                keys['ArrowLeft'] = false;
                keys['ArrowRight'] = false;
            }
        }
    });
}

// ============================================================
// Game Loop — fixed timestep to maintain consistent speed
// ============================================================
const TARGET_FPS = 60;
const FRAME_TIME = 1000 / TARGET_FPS;
let lastTime = 0;
let accumulator = 0;

function gameLoop(timestamp) {
    if (lastTime === 0) lastTime = timestamp;
    const delta = Math.min(timestamp - lastTime, 100); // cap to prevent spiral
    lastTime = timestamp;
    accumulator += delta;

    while (accumulator >= FRAME_TIME) {
        update();
        accumulator -= FRAME_TIME;
    }

    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
