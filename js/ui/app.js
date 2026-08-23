import {
    BOARD_CELLS,
    axialToPixel,
    cellLabel,
} from '../engine/hex.js';
import {
    PLAYERS,
    PLAYER_LABEL,
    QUDAK_ID,
    getDef,
    opponentOf,
    pieceSvgMarkup,
} from '../engine/pieces.js';
import {
    apply,
    createGame,
    deserializeState,
    flowerProgress,
    isFirstTurn,
    legalCellsFor,
    piecesInHand,
    qudakThreat,
    serializeState,
    threatMap,
    winMessage,
} from '../engine/rules.js';
import { chooseGengisAction, gengisLine, INTENSITIES } from '../ai/gengis.js';

const STORAGE_KEY = 'kan-gengis-v2';
const VERSION = '2.0.0';

const session = {
    screen: 'menu',
    mode: 'gengis',
    humanPlayer: PLAYERS.WHITE,
    intensity: 'kan',
    state: null,
    history: [],
    selected: null,
    voice: '',
    thinking: false,
    flash: '',
};

function root() {
    return document.getElementById('app');
}

function persist() {
    if (!session.state) {
        localStorage.removeItem(STORAGE_KEY);
        return;
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
        mode: session.mode,
        humanPlayer: session.humanPlayer,
        intensity: session.intensity,
        state: session.state,
        history: session.history,
        voice: session.voice,
    }));
}

function loadSaved() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        const data = JSON.parse(raw);
        if (!data?.state) return null;
        return data;
    } catch {
        return null;
    }
}

function isHumanTurn() {
    if (!session.state || session.state.winner || session.thinking) return false;
    if (session.mode === 'hotseat') return true;
    return session.state.turn === session.humanPlayer;
}

function startGame(mode, humanPlayer, intensity) {
    session.mode = mode;
    session.humanPlayer = humanPlayer;
    session.intensity = intensity;
    session.state = createGame();
    session.history = [];
    session.selected = null;
    session.voice = mode === 'gengis'
        ? 'Gengis toma el campo. Colocá el Qudak.'
        : 'Blancas abren con el Qudak.';
    session.flash = '';
    session.thinking = false;
    session.screen = 'game';
    persist();
    render();
    maybeGengisTurn();
}

function pushHistory() {
    session.history.push(serializeState(session.state));
    if (session.history.length > 80) session.history.shift();
}

function undo() {
    if (!session.history.length || session.thinking) return;
    const raw = session.history.pop();
    session.state = deserializeState(raw);
    session.selected = null;
    session.flash = '';
    session.voice = session.mode === 'gengis' ? 'El tiempo se pliega. Juega otra vez.' : 'Jugada deshecha.';
    persist();
    render();
}

function playAction(action) {
    if (!session.state || session.state.winner) return false;
    try {
        pushHistory();
        const prev = session.state;
        session.state = apply(session.state, action);
        session.selected = null;
        session.flash = '';
        if (session.mode === 'gengis' && action.player !== session.humanPlayer) {
            session.voice = gengisLine(prev, session.state, opponentOf(session.humanPlayer));
        } else if (session.state.captured?.length) {
            session.voice = `${session.state.captured.map((c) => c.name).join(', ')} vuelve a la reserva.`;
        }
        persist();
        render();
        if (session.state.winner) return true;
        maybeGengisTurn();
        return true;
    } catch (err) {
        session.flash = err.message;
        render();
        return false;
    }
}

function maybeGengisTurn() {
    if (session.mode !== 'gengis' || !session.state || session.state.winner) return;
    if (session.state.turn === session.humanPlayer) return;
    session.thinking = true;
    render();
    window.setTimeout(() => {
        const action = chooseGengisAction(session.state, session.intensity);
        session.thinking = false;
        if (!action) {
            session.voice = 'Gengis no encuentra jugada. El turno pasa.';
            persist();
            render();
            return;
        }
        playAction(action);
    }, 80);
}

function selectPiece(player, pieceId, fromCellId = null) {
    if (!isHumanTurn() || player !== session.state.turn) return;
    if (isFirstTurn(session.state) && pieceId !== QUDAK_ID) return;
    if (session.selected?.pieceId === pieceId && session.selected.fromCellId === fromCellId) {
        rotateSelected(1);
        return;
    }
    const piece = session.state.pieces[`${player}:${pieceId}`];
    session.selected = {
        player,
        pieceId,
        rotation: piece.rotation || 0,
        fromCellId,
    };
    render();
}

function rotateSelected(delta) {
    if (!session.selected) return;
    session.selected.rotation = (session.selected.rotation + delta + 6) % 6;
    render();
}

function onCellClick(cellId) {
    if (!isHumanTurn() || !session.selected) return;
    const { pieceId, rotation, fromCellId, player } = session.selected;
    if (fromCellId) {
        playAction({ type: 'move', player, pieceId, fromCellId, cellId, rotation });
        return;
    }
    playAction({ type: 'place', player, pieceId, cellId, rotation });
}

function removeSelected() {
    if (!isHumanTurn() || !session.selected?.fromCellId) return;
    playAction({
        type: 'remove',
        player: session.selected.player,
        pieceId: session.selected.pieceId,
        cellId: session.selected.fromCellId,
    });
}

function legalPreview() {
    if (!session.selected || !session.state) return [];
    return legalCellsFor(
        session.state,
        session.selected.pieceId,
        session.selected.rotation,
        session.selected.fromCellId,
    );
}

function pieceFace(player, pieceId, rotation, extraClass = '', fromCellId = null) {
    const def = getDef(pieceId);
    const selected = extraClass.includes('is-selected');
    const canRemove = selected && fromCellId && !isFirstTurn(session.state);
    const flop = selected
        ? `<button type="button" class="flop-rot left" data-action="rot-left" title="Rotar izquierda" aria-label="Rotar izquierda">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12a5 5 0 1 1 9.9 1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 8v4h4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
           </button>
           <button type="button" class="flop-rot right" data-action="rot-right" title="Rotar derecha" aria-label="Rotar derecha">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 12a5 5 0 1 0-9.9 1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M17 8v4h-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
           </button>`
        : '';
    const remove = canRemove
        ? `<button type="button" class="flop-remove" data-action="remove">Quitar</button>`
        : '';
    return `<div class="piece-flop ${extraClass}">
        ${flop}
        <button type="button" class="piece ${player}" data-player="${player}" data-piece="${pieceId}" data-from="${fromCellId || ''}" title="${def.name}">
            ${pieceSvgMarkup(player, pieceId, rotation)}
            <span class="piece-name">${def.name}</span>
        </button>
        ${remove}
    </div>`;
}

function reserveHtml(player) {
    const hand = piecesInHand(session.state, player)
        .sort((a, b) => a.pieceId - b.pieceId);
    const first = isFirstTurn(session.state, player);
    const turn = session.state.turn === player && isHumanTurn();
    const items = hand.map((piece) => {
        const selected = session.selected?.pieceId === piece.pieceId
            && session.selected.player === player
            && !session.selected.fromCellId;
        const locked = first && piece.pieceId !== QUDAK_ID;
        const cls = [
            selected ? 'is-selected' : '',
            locked ? 'is-locked' : '',
            turn && !locked ? 'is-playable' : '',
        ].join(' ');
        return pieceFace(player, piece.pieceId, selected ? session.selected.rotation : 0, cls, null);
    }).join('');
    const title = session.mode === 'gengis' && player !== session.humanPlayer
        ? `Gengis · ${PLAYER_LABEL[player]}`
        : PLAYER_LABEL[player];
    return `<aside class="reserve reserve-${player}">
        <h2>${title}</h2>
        <p class="reserve-count">${hand.length} en mano</p>
        <div class="reserve-grid">${items}</div>
    </aside>`;
}

function boardHtml() {
    const size = hexSize();
    const w = size * Math.sqrt(3);
    const h = size * 2;
    const pixels = BOARD_CELLS.map((cell) => ({ ...cell, ...axialToPixel(cell.q, cell.r, size) }));
    const minX = Math.min(...pixels.map((p) => p.x));
    const maxX = Math.max(...pixels.map((p) => p.x));
    const minY = Math.min(...pixels.map((p) => p.y));
    const maxY = Math.max(...pixels.map((p) => p.y));
    const pad = size * 0.28;
    const width = maxX - minX + w + pad * 2;
    const height = maxY - minY + h + pad * 2;
    const legal = new Set(legalPreview());
    const threats = threatMap(session.state);

    const cells = pixels.map((cell) => {
        const left = cell.x - minX + pad + (w / 2) - w / 2;
        const top = cell.y - minY + pad + (h / 2) - h / 2;
        const key = session.state.cells[cell.id];
        const piece = key ? session.state.pieces[key] : null;
        const threat = threats[cell.id] || 0;
        const ownTurn = piece
            && piece.player === session.state.turn
            && isHumanTurn()
            && !isFirstTurn(session.state);
        const classes = [
            'hex-cell',
            legal.has(cell.id) ? 'is-legal' : '',
            session.selected?.fromCellId && legal.has(cell.id) ? 'is-move-target' : '',
            threat === 1 ? 'is-threatened' : '',
            session.selected?.fromCellId === cell.id ? 'is-origin' : '',
            ownTurn ? 'is-movable' : '',
        ].join(' ');
        const isOrigin = session.selected?.fromCellId === cell.id;
        const shownRotation = isOrigin ? session.selected.rotation : piece?.rotation;
        const body = piece
            ? pieceSvgMarkup(piece.player, piece.pieceId, shownRotation)
            : `<span class="hex-label">${cellLabel(cell.id)}</span>`;
        const title = piece
            ? `${getDef(piece.pieceId).name} · ${cellLabel(cell.id)}`
            : cellLabel(cell.id);
        const flop = isOrigin
            ? `<button type="button" class="flop-rot left" data-action="rot-left" title="Rotar izquierda" aria-label="Rotar izquierda">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 12a5 5 0 1 1 9.9 1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 8v4h4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
               </button>
               <button type="button" class="flop-rot right" data-action="rot-right" title="Rotar derecha" aria-label="Rotar derecha">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 12a5 5 0 1 0-9.9 1" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M17 8v4h-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
               </button>
               ${!isFirstTurn(session.state) ? '<button type="button" class="flop-remove" data-action="remove">Quitar</button>' : ''}`
            : '';
        return `<div class="hex-flop ${isOrigin ? 'is-origin-flop' : ''}" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px">
            <button type="button" class="${classes}" data-cell="${cell.id}" title="${title}">${body}</button>
            ${flop}
        </div>`;
    }).join('');

    return `<div class="board-wrap"><div class="board" style="width:${width}px;height:${height}px">${cells}</div></div>`;
}

function hexSize() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const wide = vw >= 900;
    const chrome = wide ? 108 : 168;
    const reserve = wide ? Math.min(168, vw * 0.15) : 0;
    const availW = wide ? vw - reserve * 2 - 8 : vw - 12;
    const availH = vh - chrome;
    const sizeByW = availW / (7 * Math.sqrt(3) + 0.7);
    const sizeByH = availH / 11.6;
    return Math.max(12, Math.min(sizeByW, sizeByH));
}

function hudHtml() {
    const s = session.state;
    const you = session.mode === 'gengis' ? session.humanPlayer : PLAYERS.WHITE;
    const foe = opponentOf(you);
    const turnName = session.mode === 'gengis' && s.turn !== session.humanPlayer
        ? 'Gengis'
        : PLAYER_LABEL[s.turn];
    return `<div class="hud-inline">
        <strong>${s.winner ? 'Fin' : turnName}</strong>
        <span class="hud-chip">${session.mode === 'gengis' ? INTENSITIES[session.intensity].label : 'Hotseat'}</span>
        <span class="hud-meter" title="Flor propia">Flor ${flowerProgress(s, you)}/7</span>
        <span class="hud-meter foe" title="Flor rival">Rival ${flowerProgress(s, foe)}/7</span>
        <span class="hud-qudak">Qudak ${qudakStatus(s, you)}</span>
    </div>`;
}

function qudakStatus(state, player) {
    const piece = state.pieces[`${player}:${QUDAK_ID}`];
    if (!piece.cellId) return 'en reserva';
    const n = qudakThreat(state, player);
    if (n >= 1) return `bajo presión (${n})`;
    return 'seguro';
}

function controlsHtml() {
    const voice = session.thinking ? 'Gengis considera el tablero…' : session.voice;
    const flash = session.flash ? `<span class="flash">${session.flash}</span>` : '';
    const victory = session.state.winner
        ? `<span class="victory">${winMessage(session.state.winner)}</span><button type="button" data-action="rematch">Otra</button>`
        : '';
    if (!isHumanTurn() || !session.selected) {
        return `<footer class="controls">
            <p>${victory || flash || voice || 'Elegí una ficha de la reserva o una propia en el tablero para moverla.'}</p>
        </footer>`;
    }
    const def = getDef(session.selected.pieceId);
    const moving = Boolean(session.selected.fromCellId);
    const hint = moving
        ? `Mover ${def.name}: casilla verde para reubicar, o Quitar.`
        : `Colocar ${def.name}: casilla verde. También podés tocar una ficha propia ya puesta para moverla.`;
    return `<footer class="controls">
        <p>${flash || hint}</p>
        <button type="button" class="ghost" data-action="deselect">Soltar</button>
    </footer>`;
}

function menuHtml(saved) {
    return `<section class="screen menu">
        <header class="hero">
            <p class="eyebrow">MoroArte · KAN</p>
            <h1>Desafiá a Gengis</h1>
            <p class="lede">Ogodei venció a novecientos sabios. Qudak lo derrotó. Ahora el padre del imperio espera en un tablero de 37 casillas.</p>
        </header>
        <form class="challenge" data-form="gengis">
            <h2>Desafío principal</h2>
            <label>Tu bando
                <select name="color">
                    <option value="white">Blancas — abrís vos</option>
                    <option value="black">Negras — Gengis abre</option>
                </select>
            </label>
            <label>Intensidad
                <select name="intensity">
                    <option value="explorer">Explorador</option>
                    <option value="kan" selected>Kan</option>
                    <option value="gengis">Gengis</option>
                </select>
            </label>
            <button type="submit" class="primary">Desafiar a Gengis</button>
        </form>
        <div class="menu-secondary">
            <button type="button" data-action="hotseat">Dos jugadores</button>
            ${saved ? '<button type="button" data-action="continue">Continuar partida</button>' : ''}
            <button type="button" data-action="historia">Historia</button>
            <button type="button" data-action="rules">Reglamento</button>
            <button type="button" data-action="about">Acerca de</button>
        </div>
    </section>`;
}

function historiaHtml() {
    return `<section class="screen text-screen historia">
        <button type="button" class="back" data-action="menu">Volver</button>
        <p class="eyebrow">Año 1228</p>
        <h1>Historia de KAN</h1>
        <p>Ogodei, hijo de Gengis Kan y heredero del imperio mongol, solía desafiar a las personas más sabias e inteligentes a este juego. Era extremadamente difícil ganarle. Para demostrar que era el mejor jugador decidió realizar una competencia: ofreció al que pudiera vencerlo doscientos caballos, gran cantidad de oro y tierras por el equivalente a veinte mil hectáreas.</p>
        <p>En el año 1228 se organizó ese evento, que convocó a los más sabios y grandes jugadores. Ogodei consiguió derrotar a novecientos dieciséis contrincantes hasta que se presentó Qudak, quien logró vencerlo tras una ardua disputa. Ogodei cumplió y le dio las tierras. A los tres meses lo invadió, confiscó sus bienes y lo tomó prisionero.</p>
        <p>Ogodei solo podía jugar con alguien que estuviera a su nivel: por eso Qudak fue su prisionero, para jugar y perfeccionar sus estrategias. Veinte años después, Ogodei enfermó y decidió liberar a Qudak, ya muy viejo. A pesar de tener la libertad, Qudak se quedó al lado de Ogodei hasta el día de su muerte.</p>
        <p class="historia-cierre">Hoy el tablero vuelve a abrirse. Frente a vos no está Ogodei: está Gengis, el padre del imperio.</p>
    </section>`;
}

function rulesHtml() {
    return `<section class="screen text-screen">
        <button type="button" class="back" data-action="menu">Volver</button>
        <h1>Reglamento</h1>
        <p>KAN se juega en 37 hexágonos. Cada bando tiene 11 fichas. Empiezan las blancas, ambas con el Qudak.</p>
        <ol>
            <li>Cada turno es una acción: agregar, mover o quitar una ficha propia.</li>
            <li>Dos fichas adyacentes deben unirse por el color de la arista que se toca.</li>
            <li>Invadir una ficha enemiga por dos lados la devuelve a la reserva.</li>
            <li>Gana quien elimina el Qudak rival, arma la Flor del Gran Kan (7 fichas propias en racimo) o ubica las 11 fichas sin que la última toque al adversario.</li>
        </ol>
        <p>Las fichas: Guyuk, Ogodei, Kublai, Qudak, Temuyín, Yesugei, Borte, Mongke, Jamuka, Batu y Toghan.</p>
    </section>`;
}

function aboutHtml() {
    return `<section class="screen text-screen">
        <button type="button" class="back" data-action="menu">Volver</button>
        <h1>Acerca de KAN</h1>
        <p>KAN es un juego de Diego Colombres / <a href="https://www.moroarte.com/kan/" target="_blank" rel="noreferrer">MoroArte</a>.</p>
        <p>La primera demo digital fue de Julián Amé. Esta edición  ${VERSION} separa el motor de reglas, restaura el tablero de 37 casillas y enfrenta al jugador contra Gengis.</p>
        <p>En la leyenda, Ogodei —hijo de Gengis Kan— encerró a Qudak para no quedarse sin rival. Aquí el rival vuelve a ser el Kan original.</p>
    </section>`;
}

function gameHtml() {
    return `<section class="screen game">
        <header class="topbar">
            <button type="button" data-action="menu">KAN</button>
            ${hudHtml()}
            <div class="topbar-actions">
                <button type="button" data-action="undo" ${session.history.length && !session.thinking ? '' : 'disabled'}>Deshacer</button>
                <button type="button" data-action="rematch">Reiniciar</button>
            </div>
        </header>
        <div class="table">
            ${reserveHtml(PLAYERS.BLACK)}
            ${boardHtml()}
            ${reserveHtml(PLAYERS.WHITE)}
        </div>
        ${controlsHtml()}
    </section>`;
}

export function render() {
    const el = root();
    if (session.screen === 'menu') el.innerHTML = menuHtml(loadSaved());
    else if (session.screen === 'historia') el.innerHTML = historiaHtml();
    else if (session.screen === 'rules') el.innerHTML = rulesHtml();
    else if (session.screen === 'about') el.innerHTML = aboutHtml();
    else el.innerHTML = gameHtml();
    bind();
}

function bind() {
    const el = root();
    el.querySelector('[data-form="gengis"]')?.addEventListener('submit', (event) => {
        event.preventDefault();
        const data = new FormData(event.target);
        startGame('gengis', data.get('color'), data.get('intensity'));
    });
    el.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', (event) => {
            event.stopPropagation();
            handleAction(btn.dataset.action);
        });
    });
    el.querySelectorAll('.reserve .piece').forEach((btn) => {
        btn.addEventListener('click', () => {
            const from = btn.dataset.from || null;
            selectPiece(btn.dataset.player, Number(btn.dataset.piece), from);
        });
    });
    el.querySelectorAll('.hex-cell').forEach((btn) => {
        btn.addEventListener('click', () => {
            const cellId = btn.dataset.cell;
            const key = session.state.cells[cellId];
            if (key) {
                const piece = session.state.pieces[key];
                if (piece.player === session.state.turn && isHumanTurn()) {
                    selectPiece(piece.player, piece.pieceId, cellId);
                    return;
                }
            }
            onCellClick(cellId);
        });
    });
}

function handleAction(action) {
    if (action === 'menu') {
        session.screen = 'menu';
        render();
        return;
    }
    if (action === 'historia') {
        session.screen = 'historia';
        render();
        return;
    }
    if (action === 'rules') {
        session.screen = 'rules';
        render();
        return;
    }
    if (action === 'about') {
        session.screen = 'about';
        render();
        return;
    }
    if (action === 'hotseat') {
        startGame('hotseat', PLAYERS.WHITE, 'kan');
        return;
    }
    if (action === 'continue') {
        const saved = loadSaved();
        if (!saved) return;
        session.mode = saved.mode;
        session.humanPlayer = saved.humanPlayer;
        session.intensity = saved.intensity || 'kan';
        session.state = saved.state;
        session.history = saved.history || [];
        session.voice = saved.voice || '';
        session.selected = null;
        session.screen = 'game';
        render();
        maybeGengisTurn();
        return;
    }
    if (action === 'undo') undo();
    if (action === 'rematch') {
        startGame(session.mode, session.humanPlayer, session.intensity);
    }
    if (action === 'rot-left') rotateSelected(-1);
    if (action === 'rot-right') rotateSelected(1);
    if (action === 'remove') removeSelected();
    if (action === 'deselect') {
        session.selected = null;
        render();
    }
}

function onKey(event) {
    if (session.screen !== 'game') return;
    if (event.key === 'Escape') {
        session.selected = null;
        render();
    }
    if (event.key === 'q' || event.key === 'Q') rotateSelected(-1);
    if (event.key === 'e' || event.key === 'E') rotateSelected(1);
}

export function boot() {
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', () => {
        if (session.screen === 'game') render();
    });
    root().addEventListener('wheel', (event) => {
        if (!session.selected || session.screen !== 'game') return;
        event.preventDefault();
        rotateSelected(event.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    render();
}
