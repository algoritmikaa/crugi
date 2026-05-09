const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const ui = document.getElementById('ui');
const stats = document.getElementById('stats');

canvas.width = window.innerWidth;
canvas.height = window.innerHeight;

let players = [], enemies = [], projectiles = [], particles = [], keys = {};
let mouse = {x:0, y:0, down:false}, gameActive = false, mode = '', frame = 0;

window.onkeydown = e => keys[e.code] = true;
window.onkeyup = e => keys[e.code] = false;
window.onmousemove = e => { mouse.x = e.clientX; mouse.y = e.clientY; };
window.onmousedown = () => mouse.down = true;
window.onmouseup = () => mouse.down = false;

class Particle {
    constructor(x, y, color) {
        this.x = x; this.y = y; this.color = color;
        this.size = Math.random() * 3 + 1;
        this.v = { x: (Math.random()-0.5)*8, y: (Math.random()-0.5)*8 };
        this.life = 1.0;
    }
    update() { this.x += this.v.x; this.y += this.v.y; this.life -= 0.03; }
    draw() {
        ctx.save(); ctx.globalAlpha = this.life; ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI*2); ctx.fill(); ctx.restore();
    }
}

class Player {
    constructor(x, y, color, id, controls) {
        this.x = x; this.y = y; this.color = color; this.id = id; this.controls = controls;
        this.hp = 100; this.radius = 18; this.alive = true; this.reviveProgress = 0;
    }
    update() {
        if (!this.alive) return;
        if (keys[this.controls.up] && this.y > 20) this.y -= 5;
        if (keys[this.controls.down] && this.y < canvas.height - 20) this.y += 5;
        if (keys[this.controls.left] && this.x > 20) this.x -= 5;
        if (keys[this.controls.right] && this.x < canvas.width - 20) this.x += 5;

        if (this.id === 1 && mouse.down && frame % 10 === 0) 
            projectiles.push(new Projectile(this.x, this.y, Math.atan2(mouse.y - this.y, mouse.x - this.x), this.color, 1));
        
        if (this.id === 2 && frame % 10 === 0) {
            let a = null;
            if (keys['Numpad8']) a = -Math.PI/2; else if (keys['Numpad2']) a = Math.PI/2;
            else if (keys['Numpad4']) a = Math.PI; else if (keys['Numpad6']) a = 0;
            if (a !== null) projectiles.push(new Projectile(this.x, this.y, a, this.color, 2));
        }
        if (this.hp <= 0) { this.hp = 0; this.alive = false; explode(this.x, this.y, this.color); }
    }
    draw() {
        ctx.save();
        ctx.globalAlpha = this.alive ? 1 : 0.2;
        ctx.fillStyle = this.color;
        ctx.beginPath(); ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2); ctx.fill();
        if (this.alive) {
            ctx.fillStyle = '#222'; ctx.fillRect(this.x-20, this.y-30, 40, 4);
            ctx.fillStyle = this.color; ctx.fillRect(this.x-20, this.y-30, 40 * (this.hp/100), 4);
        } else if (this.reviveProgress > 0) {
            ctx.strokeStyle = '#fff'; ctx.beginPath(); ctx.arc(this.x, this.y, 25, 0, (Math.PI*2)*(this.reviveProgress/100)); ctx.stroke();
        }
        ctx.restore();
    }
}

class Enemy {
    constructor(type) {
        this.type = type;
        const side = Math.random() > 0.5;
        this.x = side ? -30 : canvas.width + 30;
        this.y = Math.random() * canvas.height;
        this.hp = type === 'bomber' ? 1 : 3;
        this.radius = type === 'bomber' ? 14 : 20;
        this.color = type === 'mele' ? '#f44' : type === 'shooter' ? '#ff0' : '#f80';
    }
    update() {
        let targets = players.filter(p => p.alive);
        if (targets.length === 0) return;
        let target = targets.reduce((prev, curr) => Math.hypot(this.x-prev.x, this.y-prev.y) < Math.hypot(this.x-curr.x, this.y-curr.y) ? prev : curr);
        
        let angle = Math.atan2(target.y - this.y, target.x - this.x);
        this.x += Math.cos(angle) * (this.type === 'bomber' ? 4 : 1.8);
        this.y += Math.sin(angle) * (this.type === 'bomber' ? 4 : 1.8);

        if (this.type === 'shooter' && frame % 100 === 0) 
            projectiles.push(new Projectile(this.x, this.y, angle, this.color, 'enemy'));

        targets.forEach(p => {
            if (Math.hypot(p.x - this.x, p.y - this.y) < this.radius + p.radius) {
                if (this.type === 'bomber') this.die(true); else p.hp -= 0.4;
            }
        });
    }
    die(isExplosion) {
        this.hp = 0; explode(this.x, this.y, this.color);
        if (isExplosion) {
            enemies.forEach(en => { if (en !== this && Math.hypot(this.x-en.x, this.y-en.y) < 120) en.die(false); });
            players.forEach(p => { if (p.alive && Math.hypot(this.x-p.x, this.y-p.y) < 120) p.hp -= 30; });
        }
    }
    draw() {
        ctx.fillStyle = this.color;
        ctx.beginPath();
        if (this.type === 'bomber') ctx.rect(this.x-12, this.y-12, 24, 24);
        else ctx.arc(this.x, this.y, this.radius, 0, Math.PI*2);
        ctx.fill();
    }
}

class Projectile {
    constructor(x, y, angle, color, owner) {
        this.x = x; this.y = y; this.color = color; this.owner = owner;
        this.v = { x: Math.cos(angle)*10, y: Math.sin(angle)*10 };
    }
    update() { this.x += this.v.x; this.y += this.v.y; }
    draw() { ctx.fillStyle = this.color; ctx.beginPath(); ctx.arc(this.x, this.y, 4, 0, Math.PI*2); ctx.fill(); }
}

function explode(x, y, color) {
    for(let i=0; i<15; i++) particles.push(new Particle(x, y, color));
}

function startGame(m) {
    mode = m; gameActive = true; ui.style.display = 'none';
    players = [new Player(200, canvas.height/2, '#00f2ff', 1, {up:'KeyW',down:'KeyS',left:'KeyA',right:'KeyD'})];
    if (mode !== 'solo') players.push(new Player(canvas.width-200, canvas.height/2, '#ff007b', 2, {up:'ArrowUp',down:'ArrowDown',left:'ArrowLeft',right:'ArrowRight'}));
    enemies = []; projectiles = []; particles = []; frame = 0; animate();
}

function animate() {
    if (!gameActive) return;
    let alivePlayers = players.filter(p => p.alive);
    if (alivePlayers.length === 0 || (mode === 'pvp' && alivePlayers.length === 1)) {
        gameActive = false; ui.style.display = 'block';
        document.getElementById('gameTitle').innerText = alivePlayers.length ? "PLAYER " + alivePlayers[0].id + " WIN" : "GAME OVER";
        return;
    }
    requestAnimationFrame(animate);
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,canvas.width,canvas.height); frame++;

    if (mode !== 'pvp' && frame % 60 === 0) enemies.push(new Enemy(['mele','shooter','bomber'][Math.floor(Math.random()*3)]));

    particles.forEach((p, i) => { p.update(); p.draw(); if (p.life <= 0) particles.splice(i, 1); });

    projectiles.forEach((pr, i) => {
        pr.update(); pr.draw();
        if (pr.x < 0 || pr.x > canvas.width || pr.y < 0 || pr.y > canvas.height) projectiles.splice(i, 1);
        if (pr.owner === 'enemy') {
            players.forEach(p => { if (p.alive && Math.hypot(pr.x-p.x, pr.y-p.y) < p.radius) { p.hp -= 10; projectiles.splice(i, 1); }});
        } else {
            enemies.forEach(en => { if (Math.hypot(pr.x-en.x, pr.y-en.y) < en.radius) { en.hp--; projectiles.splice(i, 1); if (en.hp <= 0) en.die(en.type === 'bomber'); }});
            if (mode === 'pvp') players.forEach(p => { if (p.alive && p.id !== pr.owner && Math.hypot(pr.x-p.x, pr.y-p.y) < p.radius) { p.hp -= 5; projectiles.splice(i, 1); }});
        }
    });

    enemies = enemies.filter(en => en.hp > 0);
    enemies.forEach(en => { en.update(); en.draw(); });
    players.forEach(p => { p.update(); p.draw(); });
    
    if (mode === 'coop' && alivePlayers.length === 1) {
        let dead = players.find(p => !p.alive);
        let alive = alivePlayers[0];
        if (Math.hypot(alive.x - dead.x, alive.y - dead.y) < 50) {
            dead.reviveProgress++; if (dead.reviveProgress > 100) { dead.alive = true; dead.hp = 50; dead.reviveProgress = 0; }
        } else dead.reviveProgress = 0;
    }

    stats.innerHTML = players.map(p => `<span style="color:${p.color}">${p.alive ? 'P'+p.id+': '+Math.ceil(p.hp)+'%' : 'DEAD'}</span>`).join('');
}
