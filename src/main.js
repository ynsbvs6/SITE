// Basic isometric engine and minimal Habbo-like features

const CANVAS = document.getElementById('game');
const CTX = CANVAS.getContext('2d');

// Grid config
const GRID_COLS = 16;
const GRID_ROWS = 12;
const TILE_W = 64; // width of iso tile (screen space)
const TILE_H = 32; // height of iso tile (screen space)

const STATE = {
	player: null, // { name, color, x, y }
	room: {
		width: GRID_COLS,
		height: GRID_ROWS,
		furniture: [] // { id, type, x, y, rot, data }
	},
	placement: {
		active: false,
		itemType: null,
		rot: 0
	},
	hoverTile: null,
};

// Inventory definitions
const INVENTORY = [
	{ type: 'chair', label: 'Chaise' },
	{ type: 'lamp', label: 'Lampe' },
	{ type: 'table', label: 'Table' },
];

// Helpers
function isoToScreen(x, y) {
	const screenX = (x - y) * (TILE_W / 2);
	const screenY = (x + y) * (TILE_H / 2);
	return { x: screenX, y: screenY };
}

function screenToIso(screenX, screenY, originX, originY) {
	const x = ((screenX - originX) / (TILE_W / 2) + (screenY - originY) / (TILE_H / 2)) / 2;
	const y = ((screenY - originY) / (TILE_H / 2) - (screenX - originX) / (TILE_W / 2)) / 2;
	return { x, y };
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

function tileInBounds(x, y) {
	return x >= 0 && y >= 0 && x < STATE.room.width && y < STATE.room.height;
}

function getFurnitureAt(x, y) {
	return STATE.room.furniture.find(f => f.x === x && f.y === y) || null;
}

// Camera origin centers the room
const camera = {
	x: CANVAS.width / 2,
	y: 80,
};

// Rendering
function drawTile(x, y, color) {
	const { x: sx, y: sy } = isoToScreen(x, y);
	CTX.save();
	CTX.translate(camera.x + sx, camera.y + sy);
	CTX.beginPath();
	CTX.moveTo(0, 0);
	CTX.lineTo(TILE_W / 2, TILE_H / 2);
	CTX.lineTo(0, TILE_H);
	CTX.lineTo(-TILE_W / 2, TILE_H / 2);
	CTX.closePath();
	CTX.fillStyle = color;
	CTX.fill();
	CTX.strokeStyle = '#2b3142';
	CTX.lineWidth = 1;
	CTX.stroke();
	CTX.restore();
}

function drawGrid() {
	for (let y = 0; y < STATE.room.height; y++) {
		for (let x = 0; x < STATE.room.width; x++) {
			const isHover = STATE.hoverTile && STATE.hoverTile.x === x && STATE.hoverTile.y === y;
			const color = isHover ? '#2a344f' : '#1a2031';
			drawTile(x, y, color);
		}
	}
}

function drawPlayer() {
	if (!STATE.player) return;
	const { x, y } = STATE.player;
	const { x: sx, y: sy } = isoToScreen(x, y);
	CTX.save();
	CTX.translate(camera.x + sx, camera.y + sy);
	// Simple character: circle + shadow
	CTX.fillStyle = 'rgba(0,0,0,0.35)';
	CTX.beginPath();
	CTX.ellipse(0, TILE_H * 0.7, TILE_W * 0.35, TILE_H * 0.25, 0, 0, Math.PI * 2);
	CTX.fill();

	CTX.fillStyle = STATE.player.color || '#ffb703';
	CTX.beginPath();
	CTX.arc(0, TILE_H * 0.25, 12, 0, Math.PI * 2);
	CTX.fill();
	CTX.restore();
}

function drawFurnitureItem(f) {
	const { x: sx, y: sy } = isoToScreen(f.x, f.y);
	CTX.save();
	CTX.translate(camera.x + sx, camera.y + sy);

	// Base tile raise
	CTX.translate(0, -6);
	
	if (f.type === 'chair') {
		CTX.fillStyle = '#6c8ddc';
		CTX.fillRect(-10, -4, 20, 8);
		CTX.fillStyle = '#8fb3ff';
		CTX.fillRect(-8, -12, 16, 8);
	} else if (f.type === 'lamp') {
		CTX.fillStyle = f.data?.on ? '#ffd166' : '#444a5e';
		CTX.beginPath();
		CTX.arc(0, -10, 8, 0, Math.PI * 2);
		CTX.fill();
		CTX.fillStyle = '#2a2f40';
		CTX.fillRect(-2, -4, 4, 8);
	} else if (f.type === 'table') {
		CTX.fillStyle = '#b08968';
		CTX.fillRect(-14, -6, 28, 12);
	}

	CTX.restore();
}

function drawFurniture() {
	// Simple painter's order: by y then x
	const sorted = [...STATE.room.furniture].sort((a,b)=> (a.y - b.y) || (a.x - b.x));
	for (const f of sorted) drawFurnitureItem(f);
}

function render() {
	CTX.clearRect(0, 0, CANVAS.width, CANVAS.height);
	drawGrid();
	drawFurniture();
	drawPlayer();
	requestAnimationFrame(render);
}

// Input handling
function updateHoverFromMouse(ev) {
	const rect = CANVAS.getBoundingClientRect();
	const mx = ev.clientX - rect.left;
	const my = ev.clientY - rect.top;
	const { x, y } = screenToIso(mx, my, camera.x, camera.y);
	const tx = Math.floor(x + 0.5);
	const ty = Math.floor(y + 0.5);
	if (tileInBounds(tx, ty)) STATE.hoverTile = { x: tx, y: ty };
	else STATE.hoverTile = null;
}

CANVAS.addEventListener('mousemove', updateHoverFromMouse);

CANVAS.addEventListener('click', () => {
	if (!STATE.hoverTile) return;
	const { x, y } = STATE.hoverTile;
	if (STATE.placement.active && STATE.placement.itemType) {
		if (!getFurnitureAt(x, y) && (!STATE.player || STATE.player.x !== x || STATE.player.y !== y)) {
			STATE.room.furniture.push({
				id: `${STATE.placement.itemType}-${Date.now()}`,
				type: STATE.placement.itemType,
				x, y,
				rot: STATE.placement.rot,
				data: { on: false },
			});
			saveState();
		}
		return;
	}

	// Interactions: click lamp to toggle, chair to sit
	const f = getFurnitureAt(x, y);
	if (f) {
		if (f.type === 'lamp') {
			f.data = f.data || {};
			f.data.on = !f.data.on;
			saveState();
			return;
		}
		if (f.type === 'chair' && STATE.player) {
			STATE.player.x = x;
			STATE.player.y = y;
			saveState();
			return;
		}
	}

	// Move player to tile if empty
	if (STATE.player && !getFurnitureAt(x, y)) {
		movePlayerTo(x, y);
	}
});

document.addEventListener('keydown', (ev) => {
	if (ev.key.toLowerCase() === 'r') {
		STATE.placement.rot = (STATE.placement.rot + 1) % 4;
	}
});

// Simple BFS pathfinding avoiding furniture
function movePlayerTo(destX, destY) {
	const start = { x: STATE.player.x, y: STATE.player.y };
	const queue = [start];
	const visited = new Set([`${start.x},${start.y}`]);
	const prev = new Map();
	const dirs = [ [1,0], [-1,0], [0,1], [0,-1] ];

	function isBlocked(x, y) { return !!getFurnitureAt(x, y); }

	while (queue.length) {
		const cur = queue.shift();
		if (cur.x === destX && cur.y === destY) break;
		for (const [dx, dy] of dirs) {
			const nx = cur.x + dx; const ny = cur.y + dy;
			if (!tileInBounds(nx, ny) || isBlocked(nx, ny)) continue;
			const key = `${nx},${ny}`;
			if (visited.has(key)) continue;
			visited.add(key);
			queue.push({ x: nx, y: ny });
			prev.set(key, cur);
		}
	}

	// Reconstruct
	const path = [];
	let curKey = `${destX},${destY}`;
	if (!visited.has(curKey)) return; // unreachable
	while (curKey !== `${start.x},${start.y}`) {
		const p = prev.get(curKey);
		if (!p) break;
		const [cx, cy] = curKey.split(',').map(Number);
		path.push({ x: cx, y: cy });
		curKey = `${p.x},${p.y}`;
	}
	path.reverse();

	// Animate step-by-step
	let i = 0;
	function step() {
		if (i >= path.length) return;
		STATE.player.x = path[i].x;
		STATE.player.y = path[i].y;
		i++;
		setTimeout(step, 90);
	}
	step();
	setTimeout(saveState, 100);
}

// UI and inventory
function populateInventory() {
	const container = document.getElementById('inventory-items');
	container.innerHTML = '';
	for (const item of INVENTORY) {
		const div = document.createElement('div');
		div.className = 'inv-item';
		div.textContent = item.label;
		div.addEventListener('click', () => {
			STATE.placement.active = true;
			STATE.placement.itemType = item.type;
		});
		container.appendChild(div);
	}
}

function wireUI() {
	document.getElementById('btn-place').addEventListener('click', () => {
		STATE.placement.active = !STATE.placement.active;
	});
	document.getElementById('btn-rotate').addEventListener('click', () => {
		STATE.placement.rot = (STATE.placement.rot + 1) % 4;
	});
	document.getElementById('btn-save').addEventListener('click', saveState);
	document.getElementById('btn-reset').addEventListener('click', () => {
		localStorage.removeItem('mini-habbo-state');
		location.reload();
	});
}

function updatePlayerInfo() {
	const el = document.getElementById('player-info');
	if (!STATE.player) {
		el.textContent = '';
		return;
	}
	el.textContent = `${STATE.player.name} @ (${STATE.player.x},${STATE.player.y})`;
}

// Persistence
function saveState() {
	localStorage.setItem('mini-habbo-state', JSON.stringify(STATE));
	updatePlayerInfo();
}

function loadState() {
	const raw = localStorage.getItem('mini-habbo-state');
	if (!raw) return false;
	try {
		const data = JSON.parse(raw);
		if (data && data.player && data.room) {
			STATE.player = data.player;
			STATE.room = data.room;
			STATE.placement = data.placement || STATE.placement;
			return true;
		}
	} catch {}
	return false;
}

// Character creation modal
function ensurePlayer() {
	if (STATE.player) return;
	const modal = document.getElementById('modal');
	modal.classList.remove('hidden');
	const inputName = document.getElementById('input-name');
	const inputColor = document.getElementById('input-color');
	const btn = document.getElementById('btn-create');
	btn.onclick = () => {
		const name = (inputName.value || 'Invité').slice(0, 16);
		const color = inputColor.value || '#ffb703';
		STATE.player = { name, color, x: 2, y: 2 };
		saveState();
		modal.classList.add('hidden');
		updatePlayerInfo();
	};
}

function init() {
	populateInventory();
	wireUI();
	if (!loadState()) {
		ensurePlayer();
	} else {
		updatePlayerInfo();
	}
	render();
}

init();

