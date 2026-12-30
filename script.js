// globalConfig.js
// ============================================================================
// ============================================================================

// Provides global variables used by the entire program.
// Most of this should be configuration.

// Timing multiplier for entire game engine.
let gameSpeed = 1;

// Colors
const BLUE = { r: 0x67, g: 0xd7, b: 0xf0 };
const GREEN  = { r: 0xa6, g: 0xe0, b: 0x2c };
const PINK   = { r: 0xfa, g: 0x24, b: 0x73 };
const ORANGE = { r: 0xfe, g: 0x95, b: 0x22 };
const RED    = { r: 0xff, g: 0x22, b: 0x22 };
const CHRISTMAS_RED = { r: 0xff, g: 0x3b, b: 0x4f };
const CHRISTMAS_GREEN = { r: 0x22, g: 0xc5, b: 0x75 };
const CHRISTMAS_GOLD = { r: 0xff, g: 0xd1, b: 0x55 };
const allColors = [BLUE, GREEN, PINK, ORANGE, RED, CHRISTMAS_RED, CHRISTMAS_GREEN, CHRISTMAS_GOLD];

// Hearts (normal mode only)
const MAX_HEARTS = 3;
let hearts       = MAX_HEARTS;
const MAX_HP     = 150;
let currentHP    = MAX_HP;
const BOMB_CHANCE = 0.12; // Normal mode bomb chance
const CHAOS_BOMB_CHANCE = 0.16; // Chaos mode: much more dangerous
const CHAOS_SPAWN_MIN = 420;
const CHAOS_SPAWN_MAX = 1100;

// Gameplay
const getSpawnDelay = () => {
  const settings = getGameplaySettings();
  if (isChaosGame()) {
    const chaosDelay = (CHAOS_SPAWN_MAX - state.game.cubeCount * 1.8) / settings.spawnMult;
    return Math.max(chaosDelay, CHAOS_SPAWN_MIN / settings.spawnMult);
  }
  const spawnDelayMax = isAntiLoseGame() ? 1000 : 1400;
  const spawnDelayMin = isAntiLoseGame() ? 400  : 550;
  const spawnDelay = (spawnDelayMax - state.game.cubeCount * 3.1) / settings.spawnMult;
  return Math.max(spawnDelay, spawnDelayMin / settings.spawnMult);
};

// Max cubes on screen at once in anti-lose mode
const ANTI_LOSE_MAX_TARGETS = 6;
const doubleStrongEnableScore = 2000;
// Number of cubes that must be smashed before activating a feature.
const slowmoThreshold = 10;
const strongThreshold = 25;
const spinnerThreshold = 25;

// Interaction state
let pointerIsDown = false;
// The last known position of the primary pointer in screen coordinates.`
let pointerScreen = { x: 0, y: 0 };
// Same as `pointerScreen`, but converted to scene coordinates in rAF.
let pointerScene = { x: 0, y: 0 };
// Minimum speed of pointer before "hits" are counted.
const minPointerSpeed = 30;
// The hit speed affects the direction the target post-hit. This number dampens that force.
const hitDampening = 0.1;
// Backboard receives shadows and is the farthest negative Z position of entities.
const backboardZ = -400;
const shadowColor = "#262e36";
// How much air drag is applied to standard objects
const airDrag = 0.022;
const gravity = 0.3;
// Spark config
const sparkColor = "rgba(170,221,255,.9)";
const sparkThickness = 2.2;
const airDragSpark = 0.1;
// Track pointer positions to show trail
const touchTrailColor = "rgba(170,221,255,.62)";
const touchTrailThickness = 7;
const touchPointLife = 120;
const touchPoints = [];
// Size of in-game targets. This affects rendered size and hit area.
const targetRadius = 40;
const targetHitRadius = 50;
const makeTargetGlueColor = (target) => {
  // const alpha = (target.health - 1) / (target.maxHealth - 1);
  // return `rgba(170,221,255,${alpha.toFixed(3)})`;
  return "rgb(170,221,255)";
};
// Size of target fragments
const fragRadius = targetRadius / 3;

// Progression gameplay settings. World/difficulty selections are real gameplay
// settings, not menu-only values.
function getSelectedDifficulty() {
  const id = window.ProgressionManager?.getState?.()?.currentDifficulty || "normal";
  return (window.DIFFICULTIES || []).find(d => d.id === id) || (window.DIFFICULTIES || [])[1] || { speedMult: 1, spawnMult: 1, healthBonus: 0, bombMult: 1, scoreMult: 1 };
}
function getSelectedWorld() {
  const id = window.ProgressionManager?.getState?.()?.currentWorld || "grasslands";
  return (window.WORLDS || []).find(w => w.id === id) || (window.WORLDS || [])[0] || { speedMult: 1, spawnMult: 1, gravityMult: 1, targetColors: [] };
}
const worldColorCache = new Map();

function getGameplaySettings() {
  const d = getSelectedDifficulty();
  const w = getSelectedWorld();
  return {
    speedMult: (d.speedMult || 1) * (w.speedMult || 1),
    spawnMult: (d.spawnMult || 1) * (w.spawnMult || 1),
    gravityMult: w.gravityMult || 1,
    healthBonus: d.healthBonus || 0,
    bombMult: d.bombMult || 1,
    scoreMult: d.scoreMult || 1
  };
}

function applySelectedDifficulty() {
  updateRoomTheme(state.game.mode);
}

function applySelectedWorld(worldId) {
  const world = (window.WORLDS || []).find(w => w.id === worldId);
  if (!world) return;
  document.body.classList.remove('world-grasslands','world-desert','world-volcano','world-glacier');
  document.body.classList.add(world.backgroundClass || 'world-grasslands');
  updateRoomTheme(state.game.mode);
  resetAllTargets();
  spawnTime = getSpawnDelay();
}
window.applySelectedWorld = applySelectedWorld;

// Game canvas element needed in setup.js and interaction.js
const canvas = document.querySelector("#c");

// 3D camera config
// Affects perspective
const cameraDistance = 900;
// Does not affect perspective
const sceneScale = 1;
// Objects that get too close to the camera will be faded out to transparent over this range.
// const cameraFadeStartZ = 0.8*cameraDistance - 6*targetRadius;
const cameraFadeStartZ = 0.45 * cameraDistance;
const cameraFadeEndZ = 0.65 * cameraDistance;
const cameraFadeRange = cameraFadeEndZ - cameraFadeStartZ;

// Globals used to accumlate all vertices/polygons in each frame
const allVertices = [];
const allPolys = [];
const allShadowVertices = [];
const allShadowPolys = [];

// state.js
// ============================================================================
// ============================================================================

///////////
// Enums //
///////////

// Game Modes
const GAME_MODE_RANKED   = Symbol("GAME_MODE_RANKED");
const GAME_MODE_CASUAL   = Symbol("GAME_MODE_CASUAL");
const GAME_MODE_ANTI_LOSE = Symbol("GAME_MODE_ANTI_LOSE");
const GAME_MODE_CHAOS = Symbol("GAME_MODE_CHAOS");

// Available Menus
const MENU_MAIN = Symbol("MENU_MAIN");
const MENU_PAUSE = Symbol("MENU_PAUSE");
const MENU_SCORE = Symbol("MENU_SCORE");

//////////////////
// Global State //
//////////////////

const state = {
  game: {
    mode: GAME_MODE_RANKED,
    // Run time of current game.
    time: 0,
    // Player score.
    score: 0,
    // Total number of cubes smashed in game.
    cubeCount: 0
  },
  menus: {
    // Set to `null` to hide all menus
    active: MENU_MAIN
  }
};

////////////////////////////
// Global State Selectors //
////////////////////////////

const isInGame = () => !state.menus.active;
const isMenuVisible = () => !!state.menus.active;
const isCasualGame   = () => state.game.mode === GAME_MODE_CASUAL;
const isAntiLoseGame = () => state.game.mode === GAME_MODE_ANTI_LOSE;
const isChaosGame = () => state.game.mode === GAME_MODE_CHAOS;
const isPaused = () => state.menus.active === MENU_PAUSE;

///////////////////
// Local Storage //
///////////////////

// High score is stored PER ACCOUNT (see account.js) so switching to a
// different account never shows a leftover high score from someone else's
// session — a different account starts at 0 until it earns its own.
const LEGACY_HIGH_SCORE_KEY = "__menja__highScore";
const highScoreKey = LEGACY_HIGH_SCORE_KEY + ":" + (window.CGAccount ? window.CGAccount.currentKey() : "anon");
const getHighScore = () => {
  let raw = localStorage.getItem(highScoreKey);
  // One-time migration: adopt an old shared/global high score into whichever
  // account loads first after this change, then retire the legacy key so it
  // can't leak into any other account afterwards.
  if (raw === null) {
    const legacy = localStorage.getItem(LEGACY_HIGH_SCORE_KEY);
    if (legacy !== null) {
      raw = legacy;
      try { localStorage.setItem(highScoreKey, legacy); } catch (_) {}
      try { localStorage.removeItem(LEGACY_HIGH_SCORE_KEY); } catch (_) {}
    }
  }
  return raw ? parseInt(raw, 10) : 0;
};

let _lastHighscore = getHighScore();
const setHighScore = (score) => {
  _lastHighscore = getHighScore();
  localStorage.setItem(highScoreKey, String(score));
};

const isNewHighScore = () => state.game.score > _lastHighscore;

// utils.js
// ============================================================================
// ============================================================================

const invariant = (condition, message) => {
  if (!condition) throw new Error(message);
};

/////////
// DOM //
/////////

const $ = (selector) => document.querySelector(selector);
const handleClick = (element, handler) =>
  element.addEventListener("click", handler);
const handlePointerDown = (element, handler) => {
  element.addEventListener("touchstart", handler);
  element.addEventListener("mousedown", handler);
};

////////////////////////
// Formatting Helpers //
////////////////////////

// Converts a number into a formatted string with thousand separators.
const formatNumber = (num) => num.toLocaleString();

////////////////////
// Math Constants //
////////////////////

const PI = Math.PI;
const TAU = Math.PI * 2;
const ETA = Math.PI * 0.5;

//////////////////
// Math Helpers //
//////////////////

// Clamps a number between min and max values (inclusive)
const clamp = (num, min, max) => Math.min(Math.max(num, min), max);

// Linearly interpolate between numbers a and b by a specific amount.
// mix >= 0 && mix <= 1
const lerp = (a, b, mix) => (b - a) * mix + a;

////////////////////
// Random Helpers //
////////////////////

// Generates a random number between min (inclusive) and max (exclusive)
const random = (min, max) => Math.random() * (max - min) + min;

// Generates a random integer between and possibly including min and max values
const randomInt = (min, max) => ((Math.random() * (max - min + 1)) | 0) + min;

// Returns a random element from an array
const pickOne = (arr) => arr[(Math.random() * arr.length) | 0];

///////////////////
// Color Helpers //
///////////////////

// Converts an { r, g, b } color object to a 6-digit hex code.
const colorToHex = (color) => {
  return (
    "#" +
    (color.r | 0).toString(16).padStart(2, "0") +
    (color.g | 0).toString(16).padStart(2, "0") +
    (color.b | 0).toString(16).padStart(2, "0")
  );
};

// Operates on an { r, g, b } color object.
// Returns string hex code.
// `lightness` must range from 0 to 1. 0 is pure black, 1 is pure white.
const shadeColor = (color, lightness) => {
  let other, mix;
  if (lightness < 0.5) {
    other = 0;
    mix = 1 - lightness * 2;
  } else {
    other = 255;
    mix = lightness * 2 - 1;
  }
  return (
    "#" +
    (lerp(color.r, other, mix) | 0).toString(16).padStart(2, "0") +
    (lerp(color.g, other, mix) | 0).toString(16).padStart(2, "0") +
    (lerp(color.b, other, mix) | 0).toString(16).padStart(2, "0")
  );
};

////////////////////
// Timing Helpers //
////////////////////

const _allCooldowns = [];

const makeCooldown = (rechargeTime, units = 1) => {
  let timeRemaining = 0;
  let lastTime = 0;

  const initialOptions = { rechargeTime, units };

  const updateTime = () => {
    const now = state.game.time;
    // Reset time remaining if time goes backwards.
    if (now < lastTime) {
      timeRemaining = 0;
    } else {
      // update...
      timeRemaining -= now - lastTime;
      if (timeRemaining < 0) timeRemaining = 0;
    }
    lastTime = now;
  };

  const canUse = () => {
    updateTime();
    return timeRemaining <= rechargeTime * (units - 1);
  };

  const cooldown = {
    canUse,
    useIfAble() {
      const usable = canUse();
      if (usable) timeRemaining += rechargeTime;
      return usable;
    },
    mutate(options) {
      if (options.rechargeTime) {
        // Apply recharge time delta so change takes effect immediately.
        timeRemaining -= rechargeTime - options.rechargeTime;
        if (timeRemaining < 0) timeRemaining = 0;
        rechargeTime = options.rechargeTime;
      }
      if (options.units) units = options.units;
    },
    reset() {
      timeRemaining = 0;
      lastTime = 0;
      this.mutate(initialOptions);
    }
  };

  _allCooldowns.push(cooldown);

  return cooldown;
};

const resetAllCooldowns = () =>
  _allCooldowns.forEach((cooldown) => cooldown.reset());

const makeSpawner = ({ chance, cooldownPerSpawn, maxSpawns }) => {
  const cooldown = makeCooldown(cooldownPerSpawn, maxSpawns);
  return {
    shouldSpawn() {
      return Math.random() <= chance && cooldown.useIfAble();
    },
    mutate(options) {
      if (options.chance) chance = options.chance;
      cooldown.mutate({
        rechargeTime: options.cooldownPerSpawn,
        units: options.maxSpawns
      });
    }
  };
};

////////////////////
// Vector Helpers //
////////////////////

const normalize = (v) => {
  const mag = Math.hypot(v.x, v.y, v.z);
  return {
    x: v.x / mag,
    y: v.y / mag,
    z: v.z / mag
  };
};

// Curried math helpers
const add = (a) => (b) => a + b;
// Curried vector helpers
const scaleVector = (scale) => (vector) => {
  vector.x *= scale;
  vector.y *= scale;
  vector.z *= scale;
};

////////////////
// 3D Helpers //
////////////////

// Clone array and all vertices.
function cloneVertices(vertices) {
  return vertices.map((v) => ({ x: v.x, y: v.y, z: v.z }));
}

// Copy vertex data from one array into another.
// Arrays must be the same length.
function copyVerticesTo(arr1, arr2) {
  const len = arr1.length;
  for (let i = 0; i < len; i++) {
    const v1 = arr1[i];
    const v2 = arr2[i];
    v2.x = v1.x;
    v2.y = v1.y;
    v2.z = v1.z;
  }
}

// Compute triangle midpoint.
// Mutates `middle` property of given `poly`.
function computeTriMiddle(poly) {
  const v = poly.vertices;
  poly.middle.x = (v[0].x + v[1].x + v[2].x) / 3;
  poly.middle.y = (v[0].y + v[1].y + v[2].y) / 3;
  poly.middle.z = (v[0].z + v[1].z + v[2].z) / 3;
}

// Compute quad midpoint.
// Mutates `middle` property of given `poly`.
function computeQuadMiddle(poly) {
  const v = poly.vertices;
  poly.middle.x = (v[0].x + v[1].x + v[2].x + v[3].x) / 4;
  poly.middle.y = (v[0].y + v[1].y + v[2].y + v[3].y) / 4;
  poly.middle.z = (v[0].z + v[1].z + v[2].z + v[3].z) / 4;
}

function computePolyMiddle(poly) {
  if (poly.vertices.length === 3) {
    computeTriMiddle(poly);
  } else {
    computeQuadMiddle(poly);
  }
}

// Compute distance from any polygon (tri or quad) midpoint to camera.
// Sets `depth` property of given `poly`.
// Also triggers midpoint calculation, which mutates `middle` property of `poly`.
function computePolyDepth(poly) {
  computePolyMiddle(poly);
  const dX = poly.middle.x;
  const dY = poly.middle.y;
  const dZ = poly.middle.z - cameraDistance;
  poly.depth = Math.hypot(dX, dY, dZ);
}

// Compute normal of any polygon. Uses normalized vector cross product.
// Mutates `normalName` property of given `poly`.
function computePolyNormal(poly, normalName) {
  // Store quick refs to vertices
  const v1 = poly.vertices[0];
  const v2 = poly.vertices[1];
  const v3 = poly.vertices[2];
  // Calculate difference of vertices, following winding order.
  const ax = v1.x - v2.x;
  const ay = v1.y - v2.y;
  const az = v1.z - v2.z;
  const bx = v1.x - v3.x;
  const by = v1.y - v3.y;
  const bz = v1.z - v3.z;
  // Cross product
  const nx = ay * bz - az * by;
  const ny = az * bx - ax * bz;
  const nz = ax * by - ay * bx;
  // Compute magnitude of normal and normalize
  const mag = Math.hypot(nx, ny, nz);
  const polyNormal = poly[normalName];
  polyNormal.x = nx / mag;
  polyNormal.y = ny / mag;
  polyNormal.z = nz / mag;
}

// Apply translation/rotation/scale to all given vertices.
// If `vertices` and `target` are the same array, the vertices will be mutated in place.
// If `vertices` and `target` are different arrays, `vertices` will not be touched, instead the
// transformed values from `vertices` will be written to `target` array.
function transformVertices(
  vertices,
  target,
  tX,
  tY,
  tZ,
  rX,
  rY,
  rZ,
  sX,
  sY,
  sZ
) {
  // Matrix multiplcation constants only need calculated once for all vertices.
  const sinX = Math.sin(rX);
  const cosX = Math.cos(rX);
  const sinY = Math.sin(rY);
  const cosY = Math.cos(rY);
  const sinZ = Math.sin(rZ);
  const cosZ = Math.cos(rZ);

  // Using forEach() like map(), but with a (recycled) target array.
  vertices.forEach((v, i) => {
    const targetVertex = target[i];
    // X axis rotation
    const x1 = v.x;
    const y1 = v.z * sinX + v.y * cosX;
    const z1 = v.z * cosX - v.y * sinX;
    // Y axis rotation
    const x2 = x1 * cosY - z1 * sinY;
    const y2 = y1;
    const z2 = x1 * sinY + z1 * cosY;
    // Z axis rotation
    const x3 = x2 * cosZ - y2 * sinZ;
    const y3 = x2 * sinZ + y2 * cosZ;
    const z3 = z2;

    // Scale, Translate, and set the transform.
    targetVertex.x = x3 * sX + tX;
    targetVertex.y = y3 * sY + tY;
    targetVertex.z = z3 * sZ + tZ;
  });
}

// 3D projection on a single vertex.
// Directly mutates the vertex.
const projectVertex = (v) => {
  const focalLength = cameraDistance * sceneScale;
  const depth = focalLength / (cameraDistance - v.z);
  v.x = v.x * depth;
  v.y = v.y * depth;
};

// 3D projection on a single vertex.
// Mutates a secondary target vertex.
const projectVertexTo = (v, target) => {
  const focalLength = cameraDistance * sceneScale;
  const depth = focalLength / (cameraDistance - v.z);
  target.x = v.x * depth;
  target.y = v.y * depth;
};

// PERF.js
// ============================================================================
// ============================================================================

// Dummy no-op functions.
// I use these in a special build for custom performance profiling.
const PERF_START = () => {};
const PERF_END = () => {};
const PERF_UPDATE = () => {};

// 3dModels.js
// ============================================================================
// ============================================================================

// Define models once. The origin is the center of the model.

// A simple cube, 8 vertices, 6 quads.
// Defaults to an edge length of 2 units, can be influenced with `scale`.
function makeCubeModel({ scale = 1 }) {
  return {
    vertices: [
      // top
      { x: -scale, y: -scale, z: scale },
      { x: scale, y: -scale, z: scale },
      { x: scale, y: scale, z: scale },
      { x: -scale, y: scale, z: scale },
      // bottom
      { x: -scale, y: -scale, z: -scale },
      { x: scale, y: -scale, z: -scale },
      { x: scale, y: scale, z: -scale },
      { x: -scale, y: scale, z: -scale }
    ],
    polys: [
      // z = 1
      { vIndexes: [0, 1, 2, 3] },
      // z = -1
      { vIndexes: [7, 6, 5, 4] },
      // y = 1
      { vIndexes: [3, 2, 6, 7] },
      // y = -1
      { vIndexes: [4, 5, 1, 0] },
      // x = 1
      { vIndexes: [5, 6, 2, 1] },
      // x = -1
      { vIndexes: [0, 3, 7, 4] }
    ]
  };
}

// Not very optimized - lots of duplicate vertices are generated.
function makeRecursiveCubeModel({ recursionLevel, splitFn, color, scale = 1 }) {
  const getScaleAtLevel = (level) => 1 / 3 ** level;

  // We can model level 0 manually. It's just a single, centered, cube.
  let cubeOrigins = [{ x: 0, y: 0, z: 0 }];

  // Recursively replace cubes with smaller cubes.
  for (let i = 1; i <= recursionLevel; i++) {
    const scale = getScaleAtLevel(i) * 2;
    const cubeOrigins2 = [];
    cubeOrigins.forEach((origin) => {
      cubeOrigins2.push(...splitFn(origin, scale));
    });
    cubeOrigins = cubeOrigins2;
  }

  const finalModel = { vertices: [], polys: [] };

  // Generate single cube model and scale it.
  const cubeModel = makeCubeModel({ scale: 1 });
  cubeModel.vertices.forEach(scaleVector(getScaleAtLevel(recursionLevel)));

  // Compute the max distance x, y, or z origin values will be.
  // Same result as `Math.max(...cubeOrigins.map(o => o.x))`, but much faster.
  const maxComponent =
    getScaleAtLevel(recursionLevel) * (3 ** recursionLevel - 1);

  // Place cube geometry at each origin.
  cubeOrigins.forEach((origin, cubeIndex) => {
    // To compute occlusion (shading), find origin component with greatest
    // magnitude and normalize it relative to `maxComponent`.
    const occlusion =
      Math.max(Math.abs(origin.x), Math.abs(origin.y), Math.abs(origin.z)) /
      maxComponent;
    // At lower iterations, occlusion looks better lightened up a bit.
    const occlusionLighter =
      recursionLevel > 2 ? occlusion : (occlusion + 0.8) / 1.8;
    // Clone, translate vertices to origin, and apply scale
    finalModel.vertices.push(
      ...cubeModel.vertices.map((v) => ({
        x: (v.x + origin.x) * scale,
        y: (v.y + origin.y) * scale,
        z: (v.z + origin.z) * scale
      }))
    );
    // Clone polys, shift referenced vertex indexes, and compute color.
    finalModel.polys.push(
      ...cubeModel.polys.map((poly) => ({
        vIndexes: poly.vIndexes.map(add(cubeIndex * 8))
      }))
    );
  });

  return finalModel;
}

// o: Vector3D - Position of cube's origin (center).
// s: Vector3D - Determines size of menger sponge.
function mengerSpongeSplit(o, s) {
  return [
    // Top
    { x: o.x + s, y: o.y - s, z: o.z + s },
    { x: o.x + s, y: o.y - s, z: o.z + 0 },
    { x: o.x + s, y: o.y - s, z: o.z - s },
    { x: o.x + 0, y: o.y - s, z: o.z + s },
    { x: o.x + 0, y: o.y - s, z: o.z - s },
    { x: o.x - s, y: o.y - s, z: o.z + s },
    { x: o.x - s, y: o.y - s, z: o.z + 0 },
    { x: o.x - s, y: o.y - s, z: o.z - s },
    // Bottom
    { x: o.x + s, y: o.y + s, z: o.z + s },
    { x: o.x + s, y: o.y + s, z: o.z + 0 },
    { x: o.x + s, y: o.y + s, z: o.z - s },
    { x: o.x + 0, y: o.y + s, z: o.z + s },
    { x: o.x + 0, y: o.y + s, z: o.z - s },
    { x: o.x - s, y: o.y + s, z: o.z + s },
    { x: o.x - s, y: o.y + s, z: o.z + 0 },
    { x: o.x - s, y: o.y + s, z: o.z - s },
    // Middle
    { x: o.x + s, y: o.y + 0, z: o.z + s },
    { x: o.x + s, y: o.y + 0, z: o.z - s },
    { x: o.x - s, y: o.y + 0, z: o.z + s },
    { x: o.x - s, y: o.y + 0, z: o.z - s }
  ];
}

// Helper to optimize models by merging duplicate vertices within a threshold,
// and removing all polys that share the same vertices.
// Directly mutates the model.
function optimizeModel(model, threshold = 0.0001) {
  const { vertices, polys } = model;

  const compareVertices = (v1, v2) =>
    Math.abs(v1.x - v2.x) < threshold &&
    Math.abs(v1.y - v2.y) < threshold &&
    Math.abs(v1.z - v2.z) < threshold;

  const comparePolys = (p1, p2) => {
    const v1 = p1.vIndexes;
    const v2 = p2.vIndexes;
    return (
      (v1[0] === v2[0] ||
        v1[0] === v2[1] ||
        v1[0] === v2[2] ||
        v1[0] === v2[3]) &&
      (v1[1] === v2[0] ||
        v1[1] === v2[1] ||
        v1[1] === v2[2] ||
        v1[1] === v2[3]) &&
      (v1[2] === v2[0] ||
        v1[2] === v2[1] ||
        v1[2] === v2[2] ||
        v1[2] === v2[3]) &&
      (v1[3] === v2[0] || v1[3] === v2[1] || v1[3] === v2[2] || v1[3] === v2[3])
    );
  };

  vertices.forEach((v, i) => {
    v.originalIndexes = [i];
  });

  for (let i = vertices.length - 1; i >= 0; i--) {
    for (let ii = i - 1; ii >= 0; ii--) {
      const v1 = vertices[i];
      const v2 = vertices[ii];
      if (compareVertices(v1, v2)) {
        vertices.splice(i, 1);
        v2.originalIndexes.push(...v1.originalIndexes);
        break;
      }
    }
  }

  vertices.forEach((v, i) => {
    polys.forEach((p) => {
      p.vIndexes.forEach((vi, ii, arr) => {
        const vo = v.originalIndexes;
        if (vo.includes(vi)) {
          arr[ii] = i;
        }
      });
    });
  });

  polys.forEach((p) => {
    const vi = p.vIndexes;
    p.sum = vi[0] + vi[1] + vi[2] + vi[3];
  });
  polys.sort((a, b) => b.sum - a.sum);

  // Assumptions:
  // 1. Each poly will either have no duplicates or 1 duplicate.
  // 2. If two polys are equal, they are both hidden (two cubes touching),
  //    therefore both can be removed.
  for (let i = polys.length - 1; i >= 0; i--) {
    for (let ii = i - 1; ii >= 0; ii--) {
      const p1 = polys[i];
      const p2 = polys[ii];
      if (p1.sum !== p2.sum) break;
      if (comparePolys(p1, p2)) {
        polys.splice(i, 1);
        polys.splice(ii, 1);
        i--;
        break;
      }
    }
  }

  return model;
}

// Entity.js
// ============================================================================
// ============================================================================

class Entity {
  constructor({ model, color, wireframe = false }) {
    const vertices = cloneVertices(model.vertices);
    const shadowVertices = cloneVertices(model.vertices);
    const colorHex = colorToHex(color);
    const darkColorHex = shadeColor(color, 0.4);

    const polys = model.polys.map((p) => ({
      vertices: p.vIndexes.map((vIndex) => vertices[vIndex]),
      color: color, // custom rgb color object
      wireframe: wireframe,
      strokeWidth: wireframe ? 2 : 0, // Set to non-zero value to draw stroke
      strokeColor: colorHex, // must be a CSS color string
      strokeColorDark: darkColorHex, // must be a CSS color string
      depth: 0,
      middle: { x: 0, y: 0, z: 0 },
      normalWorld: { x: 0, y: 0, z: 0 },
      normalCamera: { x: 0, y: 0, z: 0 }
    }));

    const shadowPolys = model.polys.map((p) => ({
      vertices: p.vIndexes.map((vIndex) => shadowVertices[vIndex]),
      wireframe: wireframe,
      normalWorld: { x: 0, y: 0, z: 0 }
    }));

    this.projected = {}; // Will store 2D projected data
    this.model = model;
    this.vertices = vertices;
    this.polys = polys;
    this.shadowVertices = shadowVertices;
    this.shadowPolys = shadowPolys;
    this.reset();
  }

  // Better names: resetEntity, resetTransform, resetEntityTransform
  reset() {
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.xD = 0;
    this.yD = 0;
    this.zD = 0;

    this.rotateX = 0;
    this.rotateY = 0;
    this.rotateZ = 0;
    this.rotateXD = 0;
    this.rotateYD = 0;
    this.rotateZD = 0;

    this.scaleX = 1;
    this.scaleY = 1;
    this.scaleZ = 1;

    this.projected.x = 0;
    this.projected.y = 0;
  }

  transform() {
    transformVertices(
      this.model.vertices,
      this.vertices,
      this.x,
      this.y,
      this.z,
      this.rotateX,
      this.rotateY,
      this.rotateZ,
      this.scaleX,
      this.scaleY,
      this.scaleZ
    );

    copyVerticesTo(this.vertices, this.shadowVertices);
  }

  // Projects origin point, stored as `projected` property.
  project() {
    projectVertexTo(this, this.projected);
  }
}

// getTarget.js
// ============================================================================
// ============================================================================

// All active targets
const targets = [];

// Pool target instances by color, using a Map.
// keys are color objects, and values are arrays of targets.
// Also pool wireframe instances separately.
const targetPool = new Map(allColors.map((c) => [c, []]));
const targetWireframePool = new Map(allColors.map((c) => [c, []]));

const getTarget = (() => {
  const slowmoSpawner = makeSpawner({
    chance: 0.5,
    cooldownPerSpawn: 10000,
    maxSpawns: 1
  });

  let doubleStrong = false;
  const strongSpawner = makeSpawner({
    chance: 0.3,
    cooldownPerSpawn: 12000,
    maxSpawns: 1
  });

  const spinnerSpawner = makeSpawner({
    chance: 0.1,
    cooldownPerSpawn: 10000,
    maxSpawns: 1
  });

  // Cached array instances, no need to allocate every time.
  const axisOptions = [
    ["x", "y"],
    ["y", "z"],
    ["z", "x"]
  ];

  function getTargetOfStyle(color, wireframe) {
    const pool = wireframe ? targetWireframePool : targetPool;
    if (!pool.has(color)) pool.set(color, []);
    let target = pool.get(color).pop();
    if (!target) {
      target = new Entity({
        model: optimizeModel(
          makeRecursiveCubeModel({
            recursionLevel: 1,
            splitFn: mengerSpongeSplit,
            scale: targetRadius
          })
        ),
        color: color,
        wireframe: wireframe
      });

      // Init any properties that will be used.
      // These will not be automatically reset when recycled.
      target.color = color;
      target.wireframe = wireframe;
      // Some properties don't have their final value yet.
      // Initialize with any value of the right type.
      target.hit = false;
      target.maxHealth = 0;
      target.health = 0;
    }
    return target;
  }

  return function getTarget() {
    if (doubleStrong && state.game.score <= doubleStrongEnableScore) {
      doubleStrong = false;
      // Spawner is reset automatically when game resets.
    } else if (!doubleStrong && state.game.score > doubleStrongEnableScore) {
      doubleStrong = true;
      strongSpawner.mutate({ maxSpawns: 2 });
    }

    // Target Parameters
    // --------------------------------
    const settings = getGameplaySettings();
    const world = getSelectedWorld();
    const colorPool = (world.targetColors || []).map(hex => {
      // Reuse one colour object per hex: the target/fragment pools are keyed by
      // object identity, so a fresh object every spawn breaks shattering.
      if (!worldColorCache.has(hex)) {
        const n = parseInt(hex.replace("#", ""), 16);
        worldColorCache.set(hex, { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 });
      }
      return worldColorCache.get(hex);
    });
    let color = pickOne(colorPool.length ? colorPool : [BLUE, GREEN, ORANGE]);
    let wireframe = false;
    let health = 1 + settings.healthBonus;
    let maxHealth = 3 + settings.healthBonus;
    let isBomb = false;
    let isChristmasPresent = false;
    let isSantaAtomicHazard = false;
    const christmasMoment = !!window.CGChristmasEvent?.isSantaMoment?.();
    const menuChristmasPresent = !!window.CGChristmasEvent?.isMenuPresentMode?.();
    const spinner =
      state.game.cubeCount >= spinnerThreshold &&
      isInGame() &&
      spinnerSpawner.shouldSpawn();

    // Target Parameter Overrides
    // --------------------------------
    // During Santa's New Year moment, festive gift-cubes join the normal targets.
    if ((christmasMoment && Math.random() < 0.24) ||
        (menuChristmasPresent && Math.random() < 0.30)) {
      isChristmasPresent = true;
      color = pickOne([CHRISTMAS_RED, CHRISTMAS_GREEN, CHRISTMAS_GOLD]);
      health = 1;
      maxHealth = 1;
    }

    // Chaos has substantially more bombs; Normal keeps its original chance.
    if (!isChristmasPresent) {
      const santaAtomicHazard = christmasMoment && Math.random() < 0.22;
      if (santaAtomicHazard ||
          (state.game.mode === GAME_MODE_RANKED && Math.random() < Math.min(0.95, BOMB_CHANCE * settings.bombMult)) ||
          (isChaosGame() && Math.random() < Math.min(0.95, CHAOS_BOMB_CHANCE * settings.bombMult))) {
        isBomb  = true;
        isSantaAtomicHazard = santaAtomicHazard;
        color   = RED;
        health  = 1;
      } else if (
        state.game.cubeCount >= slowmoThreshold &&
        slowmoSpawner.shouldSpawn()
      ) {
        color = BLUE;
        wireframe = true;
      } else if (
        state.game.cubeCount >= strongThreshold &&
        strongSpawner.shouldSpawn()
      ) {
        color = PINK;
        health = 3;
      }
    }

    // Target Creation
    // --------------------------------
    const target = getTargetOfStyle(color, wireframe);
    target.hit      = false;
    target.isBomb   = isBomb;
    target.isChristmasPresent = isChristmasPresent;
    target.isSantaAtomicHazard = isSantaAtomicHazard;
    if (isChristmasPresent && menuChristmasPresent) {
      target.scaleX = target.scaleY = target.scaleZ = 1.35;
    }
    target.maxHealth = maxHealth;
    target.health   = health;
    updateTargetHealth(target, 0);

    const spinSpeeds = [Math.random() * 0.1 - 0.05, Math.random() * 0.1 - 0.05];

    if (spinner) {
      // Ends up spinning a random axis
      spinSpeeds[0] = -0.25;
      spinSpeeds[1] = 0;
      target.rotateZ = random(0, TAU);
    }

    const axes = pickOne(axisOptions);

    spinSpeeds.forEach((spinSpeed, i) => {
      switch (axes[i]) {
        case "x":
          target.rotateXD = spinSpeed;
          break;
        case "y":
          target.rotateYD = spinSpeed;
          break;
        case "z":
          target.rotateZD = spinSpeed;
          break;
      }
    });

    return target;
  };
})();

const updateTargetHealth = (target, healthDelta) => {
  target.health += healthDelta;
  // Only update stroke on non-wireframe targets.
  // Showing "glue" is a temporary attempt to display health. For now, there's
  // no reason to have wireframe targets with high health, so we're fine.
  if (!target.wireframe) {
    const strokeWidth = target.health - 1;
    const strokeColor = makeTargetGlueColor(target);
    for (let p of target.polys) {
      p.strokeWidth = strokeWidth;
      p.strokeColor = strokeColor;
    }
  }
};

const returnTarget = (target) => {
  target.reset();
  const pool = target.wireframe ? targetWireframePool : targetPool;
  if (!pool.has(target.color)) pool.set(target.color, []);
  pool.get(target.color).push(target);
};

function resetAllTargets() {
  while (targets.length) {
    returnTarget(targets.pop());
  }
}

// createBurst.js
// ============================================================================
// ============================================================================

// Track all active fragments
const frags = [];
// Pool inactive fragments by color, using a Map.
// keys are color objects, and values are arrays of fragments.
// // Also pool wireframe instances separately.
const fragPool = new Map(allColors.map((c) => [c, []]));
const fragWireframePool = new Map(allColors.map((c) => [c, []]));

const createBurst = (() => {
  // Precompute some private data to be reused for all bursts.
  const basePositions = mengerSpongeSplit({ x: 0, y: 0, z: 0 }, fragRadius * 2);
  const positions = cloneVertices(basePositions);
  const prevPositions = cloneVertices(basePositions);
  const velocities = cloneVertices(basePositions);

  const basePositionNormals = basePositions.map(normalize);
  const positionNormals = cloneVertices(basePositionNormals);

  const fragCount = basePositions.length;

  function getFragForTarget(target) {
    const pool = target.wireframe ? fragWireframePool : fragPool;
    if (!pool.has(target.color)) pool.set(target.color, []);
    let frag = pool.get(target.color).pop();
    if (!frag) {
      frag = new Entity({
        model: makeCubeModel({ scale: fragRadius }),
        color: target.color,
        wireframe: target.wireframe
      });
      frag.color = target.color;
      frag.wireframe = target.wireframe;
    }
    return frag;
  }

  return (target, force = 1) => {
    // Calculate fragment positions, and what would have been the previous positions
    // when still a part of the larger target.
    transformVertices(
      basePositions,
      positions,
      target.x,
      target.y,
      target.z,
      target.rotateX,
      target.rotateY,
      target.rotateZ,
      1,
      1,
      1
    );
    transformVertices(
      basePositions,
      prevPositions,
      target.x - target.xD,
      target.y - target.yD,
      target.z - target.zD,
      target.rotateX - target.rotateXD,
      target.rotateY - target.rotateYD,
      target.rotateZ - target.rotateZD,
      1,
      1,
      1
    );

    // Compute velocity of each fragment, based on previous positions.
    // Will write to `velocities` array.
    for (let i = 0; i < fragCount; i++) {
      const position = positions[i];
      const prevPosition = prevPositions[i];
      const velocity = velocities[i];

      velocity.x = position.x - prevPosition.x;
      velocity.y = position.y - prevPosition.y;
      velocity.z = position.z - prevPosition.z;
    }

    // Apply target rotation to normals
    transformVertices(
      basePositionNormals,
      positionNormals,
      0,
      0,
      0,
      target.rotateX,
      target.rotateY,
      target.rotateZ,
      1,
      1,
      1
    );

    for (let i = 0; i < fragCount; i++) {
      const position = positions[i];
      const velocity = velocities[i];
      const normal = positionNormals[i];

      const frag = getFragForTarget(target);

      frag.x = position.x;
      frag.y = position.y;
      frag.z = position.z;
      frag.rotateX = target.rotateX;
      frag.rotateY = target.rotateY;
      frag.rotateZ = target.rotateZ;

      const burstSpeed = 2 * force;
      const randSpeed = 2 * force;
      const rotateScale = 0.015;
      frag.xD = velocity.x + normal.x * burstSpeed + Math.random() * randSpeed;
      frag.yD = velocity.y + normal.y * burstSpeed + Math.random() * randSpeed;
      frag.zD = velocity.z + normal.z * burstSpeed + Math.random() * randSpeed;
      frag.rotateXD = frag.xD * rotateScale;
      frag.rotateYD = frag.yD * rotateScale;
      frag.rotateZD = frag.zD * rotateScale;

      frags.push(frag);
    }
  };
})();

const returnFrag = (frag) => {
  frag.reset();
  const pool = frag.wireframe ? fragWireframePool : fragPool;
  if (!pool.has(frag.color)) pool.set(frag.color, []);
  pool.get(frag.color).push(frag);
};

// sparks.js
// ============================================================================
// ============================================================================

const sparks = [];
const sparkPool = [];

function addSpark(x, y, xD, yD) {
  const spark = sparkPool.pop() || {};

  spark.x = x + xD * 0.5;
  spark.y = y + yD * 0.5;
  spark.xD = xD;
  spark.yD = yD;
  spark.life = random(200, 300);
  spark.maxLife = spark.life;

  sparks.push(spark);

  return spark;
}

// Spherical spark burst
function sparkBurst(x, y, count, maxSpeed) {
  const angleInc = TAU / count;
  for (let i = 0; i < count; i++) {
    const angle = i * angleInc + angleInc * Math.random();
    const speed = (1 - Math.random() ** 3) * maxSpeed;
    addSpark(x, y, Math.sin(angle) * speed, Math.cos(angle) * speed);
  }
  // Emit particle FX (particles.js hooks this)
  if (window._sparkBurst_patched && window.CubeParticles) {
    const sc = { x, y };
    const vScale = window._cgViewScale || (window.innerHeight / 1000);
    const halfW  = window._cgHalfW    || (window.innerWidth / 2);
    const halfH  = window._cgHalfH    || (window.innerHeight / 2);
    const sx = (x + halfW) * vScale;
    const sy = (y + halfH) * vScale;
    const colors = [
      { r: 103, g: 215, b: 240 },
      { r: 166, g: 224, b:  44 },
      { r: 250, g:  36, b: 115 },
      { r: 254, g: 149, b:  34 },
    ];
    const color = colors[Math.floor(Math.random() * colors.length)];
    if (count >= 8) {
      window.CubeParticles.emitDestroyFX(sx, sy, color);
    } else {
      window.CubeParticles.addLight(sx, sy, color, 100, 0.9, 0.5);
    }
  }
}

// Make a target "leak" sparks from all vertices.
// This is used to create the effect of target glue "shedding".
let glueShedVertices;
function glueShedSparks(target) {
  if (!glueShedVertices) {
    glueShedVertices = cloneVertices(target.vertices);
  } else {
    copyVerticesTo(target.vertices, glueShedVertices);
  }

  glueShedVertices.forEach((v) => {
    if (Math.random() < 0.4) {
      projectVertex(v);
      addSpark(v.x, v.y, random(-12, 12), random(-12, 12));
    }
  });
}

function returnSpark(spark) {
  sparkPool.push(spark);
}

// hud.js
// ============================================================================
// ============================================================================

const hudContainerNode = $(".hud");

function setHudVisibility(visible) {
  if (visible) {
    hudContainerNode.style.display = "block";
  } else {
    hudContainerNode.style.display = "none";
  }
}

///////////
// Score //
///////////
const scoreNode = $(".score-lbl");
const cubeCountNode = $(".cube-count-lbl");

function renderScoreHud() {
  if (isCasualGame()) {
    scoreNode.style.display = "none";
    cubeCountNode.style.opacity = 1;
  } else {
    t("SCORE:").then(s => { scoreNode.innerText = `${s} ${state.game.score}`; });
    scoreNode.style.display = "block";
    cubeCountNode.style.opacity = 0.65;
  }
  t("CUBES SMASHED:").then(s => { cubeCountNode.innerText = `${s} ${state.game.cubeCount}`; });
}

renderScoreHud();

//////////////////
// Pause Button //
//////////////////

handlePointerDown($(".pause-btn"), () => pauseGame());

////////////////////
// Slow-Mo Status //
////////////////////

const slowmoNode = $(".slowmo");
const slowmoBarNode = $(".slowmo__bar");

function renderSlowmoStatus(percentRemaining) {
  slowmoNode.style.opacity = percentRemaining === 0 ? 0 : 1;
  slowmoBarNode.style.transform = `scaleX(${percentRemaining.toFixed(3)})`;
}

// menus.js
// ============================================================================
// ============================================================================

// Top-level menu containers
const menuContainerNode = $(".menus");
const menuMainNode = $(".menu--main");
const menuPauseNode = $(".menu--pause");
const menuScoreNode = $(".menu--score");

const finalScoreLblNode = $(".final-score-lbl");
const highScoreLblNode = $(".high-score-lbl");

function showMenu(node) {
  node.classList.add("active");
}

function hideMenu(node) {
  node.classList.remove("active");
}

function renderMenus() {
  hideMenu(menuMainNode);
  hideMenu(menuPauseNode);
  hideMenu(menuScoreNode);

  switch (state.menus.active) {
    case MENU_MAIN:
      showMenu(menuMainNode);
      break;
    case MENU_PAUSE:
      showMenu(menuPauseNode);
      break;
    case MENU_SCORE:
      finalScoreLblNode.textContent = formatNumber(state.game.score);
      if (isNewHighScore()) {
        t("New High Score!").then(s => { highScoreLblNode.textContent = s; });
      } else {
        t("High Score:").then(s => {
          highScoreLblNode.textContent = `${s} ${formatNumber(getHighScore())}`;
        });
      }
      // Show hearts lost on game over screen
      (function() {
        let goHearts = document.getElementById('go-hearts-display');
        if (!goHearts) {
          goHearts = document.createElement('div');
          goHearts.id = 'go-hearts-display';
          goHearts.style.cssText = [
            'font-size:2rem','margin:0.3em 0 0.8em','text-align:center',
            'filter:drop-shadow(0 0 8px rgba(255,50,50,0.9))',
            'animation:goHeartsPop 0.5s ease'
          ].join(';');
          // Insert before trophyResult or before play-again button
          const anchor = document.getElementById('trophyResult') || menuScoreNode.querySelector('.play-again-btn');
          if (anchor) menuScoreNode.insertBefore(goHearts, anchor);
        }
        // Build HP display
        let html = '';
        if (currentHP <= 0) {
          html = '<span style="font-size:1.2rem;color:#ff4444;letter-spacing:0.1em">💔 NO HP LEFT</span>';
        } else {
          html = `<span style="font-size:1.1rem;color:#a6e02c;letter-spacing:0.08em">❤️ ${Math.round(currentHP)} / ${MAX_HP} HP</span>`;
        }
        goHearts.innerHTML = html;
        if (!document.getElementById('goHeartStyle')) {
          const s = document.createElement('style');
          s.id = 'goHeartStyle';
          s.textContent = '@keyframes goHeartsPop{from{transform:scale(0.5);opacity:0}to{transform:scale(1);opacity:1}}';
          document.head.appendChild(s);
        }
        // Mode label
        let modeLabel = document.getElementById('go-mode-label');
        if (!modeLabel) {
          modeLabel = document.createElement('div');
          modeLabel.id = 'go-mode-label';
          modeLabel.style.cssText = 'font-size:0.7rem;letter-spacing:0.15em;opacity:0.5;margin-bottom:0.5em;text-align:center';
          menuScoreNode.querySelector('h1').insertAdjacentElement('afterend', modeLabel);
        }
        modeLabel.textContent = state.game.mode === GAME_MODE_RANKED ? '⚔️ NORMAL MODE' :
                                state.game.mode === GAME_MODE_ANTI_LOSE ? '🛡️ ANTI-LOSE MODE' : state.game.mode === GAME_MODE_CHAOS ? '⚡ CHAOS MODE' : 'CASUAL MODE';
      })();
      showMenu(menuScoreNode);
      break;
  }

  setHudVisibility(!isMenuVisible());
  menuContainerNode.classList.toggle("has-active", isMenuVisible());
  menuContainerNode.classList.toggle(
    "interactive-mode",
    isMenuVisible() && pointerIsDown
  );
}

renderMenus();

////////////////////
// Button Actions //
////////////////////

// ── Session time limits (Normal mode only) ───────────────────────────────────
// Guest       → 5 min  (300s)
// Account     → 30 min (1800s)
// Google      → 60 min (3600s)
// Premium     → unlimited (purchased)
const SESSION_LIMITS = {
  guest:     5  * 60,
  account:   30 * 60,
  google:    60 * 60,
  premium:   Infinity,
};

let sessionStartTime  = null; // Date.now() when normal mode started
let sessionWarned     = false; // showed 1-min warning
let sessionTimerEl    = null;

function getSessionLimit() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem("cg_current_user")); } catch(_) {}
  if (!user || user.isGuest)           return SESSION_LIMITS.guest;
  if (user.premiumUntil && Date.now() < user.premiumUntil) return SESSION_LIMITS.premium;
  if (user.provider === "google")      return SESSION_LIMITS.google;
  return SESSION_LIMITS.account;
}

function getSessionLimitLabel() {
  const s = getSessionLimit();
  if (s === Infinity) return "Unlimited";
  const m = Math.round(s / 60);
  return m + " min";
}

function startSessionTimer() {
  sessionStartTime = Date.now();
  sessionWarned    = false;
  renderSessionTimer();
}

function renderSessionTimer() {
  if (!sessionTimerEl) {
    sessionTimerEl = document.createElement("div");
    sessionTimerEl.id = "session-timer";
    sessionTimerEl.style.cssText = [
      "position:fixed","bottom:14px","right:16px",
      "font-family:'Orbitron',monospace","font-size:11px",
      "color:rgba(255,255,255,0.4)","letter-spacing:0.08em",
      "pointer-events:none","z-index:999"
    ].join(";");
    document.body.appendChild(sessionTimerEl);
  }
  const limit = getSessionLimit();
  const show  = state.game.mode === GAME_MODE_RANKED && isInGame() && sessionStartTime;
  sessionTimerEl.style.display = show ? "block" : "none";
  if (!show) return;
  if (limit === Infinity) { sessionTimerEl.textContent = "⏱ Unlimited"; return; }
  const elapsed  = Math.floor((Date.now() - sessionStartTime) / 1000);
  const remaining = Math.max(0, limit - elapsed);
  const m = String(Math.floor(remaining / 60)).padStart(2,"0");
  const s = String(remaining % 60).padStart(2,"0");
  if (remaining <= 60) {
    sessionTimerEl.style.color = "rgba(255,80,80,0.9)";
    sessionTimerEl.textContent = `⏱ ${m}:${s} left`;
  } else {
    sessionTimerEl.style.color = "rgba(255,255,255,0.4)";
    sessionTimerEl.textContent = `⏱ ${m}:${s}`;
  }
}

function tickSessionTimer() {
  if (window._cgCompetitionNoSession || state.game.mode !== GAME_MODE_RANKED || !isInGame() || !sessionStartTime) return;
  const limit   = getSessionLimit();
  if (limit === Infinity) return;
  const elapsed = (Date.now() - sessionStartTime) / 1000;
  const remaining = limit - elapsed;

  // 1-minute warning
  if (!sessionWarned && remaining <= 60 && remaining > 0) {
    sessionWarned = true;
    showComboLabel("⏱ 1 MIN LEFT!");
  }

  // Time's up
  if (remaining <= 0) {
    sessionStartTime = null;
    showSessionExpiredModal();
    endGame();
  }

  renderSessionTimer();
}

function showSessionExpiredModal() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem("cg_current_user")); } catch(_) {}
  const isGuest   = !user || user.isGuest;
  const isAccount = user && !user.isGuest && user.provider !== "google";
  const isGoogle  = user && user.provider === "google";

  const overlay = document.createElement("div");
  overlay.id = "session-modal";
  overlay.style.cssText = [
    "position:fixed","inset:0","background:rgba(0,0,0,0.85)",
    "z-index:99999","display:flex","align-items:center","justify-content:center",
    "font-family:'Orbitron',monospace","animation:fadeIn 0.3s ease"
  ].join(";");

  let upgradeMsg = "";
  if (isGuest)        upgradeMsg = `<p style="font-size:11px;color:rgba(255,255,255,0.5);margin:0 0 16px">Create a free account for <b style="color:#00dcff">30 min</b> or sign in with Google for <b style="color:#00dcff">1 hour</b></p>`;
  else if (isAccount) upgradeMsg = `<p style="font-size:11px;color:rgba(255,255,255,0.5);margin:0 0 16px">Sign in with Google for <b style="color:#00dcff">1 hour</b> — or get <b style="color:#ffd700">Premium</b> for unlimited time</p>`;
  else if (isGoogle)  upgradeMsg = `<p style="font-size:11px;color:rgba(255,255,255,0.5);margin:0 0 16px">Get <b style="color:#ffd700">Premium</b> for <b>unlimited</b> Normal mode — just $50/month</p>`;

  overlay.innerHTML = `
    <div style="background:#040a1c;border:1px solid rgba(0,220,255,0.2);border-radius:16px;padding:32px 28px;text-align:center;max-width:340px;width:90%">
      <div style="font-size:32px;margin-bottom:12px">⏰</div>
      <div style="font-size:16px;font-weight:900;color:#fff;letter-spacing:0.1em;margin-bottom:8px">TIME'S UP!</div>
      <div style="font-size:11px;color:rgba(255,255,255,0.4);margin-bottom:16px;letter-spacing:0.05em">Your Normal mode session has ended</div>
      ${upgradeMsg}
      <div style="display:flex;flex-direction:column;gap:8px">
        <button onclick="document.getElementById('session-modal').remove();window.location.href='./login.html'" style="padding:10px;background:rgba(0,220,255,0.1);border:1px solid rgba(0,220,255,0.3);border-radius:8px;color:#00dcff;font-family:'Orbitron',monospace;font-size:11px;cursor:pointer;letter-spacing:0.08em">
          ${isGuest ? "CREATE ACCOUNT" : "VIEW PROFILE"}
        </button>
        <button onclick="document.getElementById('session-modal').remove();window.open('https://www.paypal.com/paypalme/YOUR_USERNAME/50','_blank')" style="padding:10px;background:rgba(255,215,0,0.1);border:1px solid rgba(255,215,0,0.3);border-radius:8px;color:#ffd700;font-family:'Orbitron',monospace;font-size:11px;cursor:pointer;letter-spacing:0.08em">
          ⭐ GET PREMIUM — $50/MO
        </button>
        <button onclick="document.getElementById('session-modal').remove()" style="padding:8px;background:transparent;border:1px solid rgba(255,255,255,0.1);border-radius:8px;color:rgba(255,255,255,0.4);font-family:'Orbitron',monospace;font-size:10px;cursor:pointer">
          CLOSE
        </button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
}

// Main Menu
const modeSelectOverlay = $("#modeSelectOverlay");

function closeModeSelect() {
  modeSelectOverlay?.classList.remove("open");
  modeSelectOverlay?.setAttribute("aria-hidden", "true");
}

handleClick($(".play-btn"), () => {
  modeSelectOverlay?.classList.add("open");
  modeSelectOverlay?.setAttribute("aria-hidden", "false");
});

handleClick($("#modeSelectClose"), closeModeSelect);

document.querySelectorAll(".mode-choice").forEach((button) => {
  button.addEventListener("click", () => {
    const mode = button.dataset.mode;
    closeModeSelect();

    if (mode !== "run" && window.cubeGameTimerRecord?.hide) window.cubeGameTimerRecord.hide();

    if (mode === "normal") {
      setGameMode(GAME_MODE_RANKED);
      setActiveMenu(null);
      resetGame();
      startSessionTimer();
    } else if (mode === "anti") {
      setGameMode(GAME_MODE_ANTI_LOSE);
      setActiveMenu(null);
      resetGame();
    } else if (mode === "chaos") {
      setGameMode(GAME_MODE_CHAOS);
      setActiveMenu(null);
      resetGame();
    } else if (mode === "run") {
      // Run Mode uses the normal gameplay rules with a dedicated time-record flow.
      setGameMode(GAME_MODE_RANKED);
      setActiveMenu(null);
      resetGame();
      if (window.cubeGameTimerRecord?.start) window.cubeGameTimerRecord.start();
    }
  });
});

modeSelectOverlay?.addEventListener("click", (event) => {
  if (event.target === modeSelectOverlay) closeModeSelect();
});

// ── Combo system (anti-lose mode) ───────────────────────────────────────────
let comboCount    = 0;
let comboTimer    = null;
const COMBO_WINDOW = 1800; // ms between cuts to keep combo alive

function triggerCombo() {
  if (!isAntiLoseGame()) return;
  comboCount++;
  clearTimeout(comboTimer);
  comboTimer = setTimeout(() => { comboCount = 0; }, COMBO_WINDOW);

  if (comboCount >= 2) {
    showComboLabel(comboCount);
    incrementScore((comboCount - 1) * 5); // bonus points per combo
  }
}

function showComboLabel(count) {
  let el = document.getElementById("combo-label");
  if (!el) {
    el = document.createElement("div");
    el.id = "combo-label";
    el.style.cssText = [
      "position:fixed","top:22%","left:50%","transform:translateX(-50%) scale(0.6)",
      "font-family:'Orbitron',monospace","font-size:clamp(22px,5vw,42px)","font-weight:900",
      "color:#ffe000","text-shadow:0 0 20px rgba(255,220,0,0.8),0 0 40px rgba(255,180,0,0.5)",
      "pointer-events:none","z-index:9999","opacity:0",
      "transition:opacity 0.15s,transform 0.15s",
      "letter-spacing:0.1em","white-space:nowrap"
    ].join(";");
    document.body.appendChild(el);
  }
  const labels = ["","","COMBO!","DOUBLE COMBO!","TRIPLE!","QUAD!","INSANE!","UNSTOPPABLE!"];
  const rawLabel = labels[count] || `x${count} COMBO!`;
  t(rawLabel).then(s => { el.textContent = s; });
  el.style.opacity = "1";
  el.style.transform = "translateX(-50%) scale(1)";
  clearTimeout(el._hide);
  el._hide = setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateX(-50%) scale(0.7)";
  }, 900);
}

// Pause Menu
handleClick($(".resume-btn"), () => resumeGame());
handleClick($(".menu-btn--pause"), () => setActiveMenu(MENU_MAIN));

// Score Menu
handleClick($(".play-again-btn"), () => {
  setActiveMenu(null);
  resetGame();
});

handleClick($(".menu-btn--score"), () => setActiveMenu(MENU_MAIN));

// actions.js
// ============================================================================
// ============================================================================

//////////////////
// MENU ACTIONS //
//////////////////

function setActiveMenu(menu) {
  state.menus.active = menu;
  // Keep progression balances out of the way while the player is actively
  // slicing cubes. They return automatically on pause, game over, and menus.
  document.body.classList.toggle("is-playing", menu === null);
  if (menu === MENU_MAIN || menu === MENU_SCORE) {
    resetAllTargets();
    if (sessionTimerEl) sessionTimerEl.style.display = "none";
  }
  // Update room theme
  if (menu === MENU_MAIN) {
    updateRoomTheme('menu');
  } else if (menu === MENU_SCORE) {
    updateRoomTheme('gameover');
  } else if (!menu) {
    // entering game — theme already set by setGameMode
    updateRoomTheme(state.game.mode);
  }
  renderMenus();
  renderHearts();
}

/////////////////
// HUD ACTIONS //
/////////////////

function setScore(score) {
  state.game.score = score;
  renderScoreHud();
}

// ── HP Bar UI ──────────────────────────────────────────────────────────────
function renderHearts() {
  let el = document.getElementById("hearts-hud");
  if (!el) {
    el = document.createElement("div");
    el.id = "hearts-hud";
    el.style.cssText = [
      "position:fixed","top:14px","left:50%","transform:translateX(-50%)",
      "display:flex","flex-direction:column","align-items:center","gap:3px",
      "z-index:999","pointer-events:none","width:min(220px,55vw)"
    ].join(";");

    const track = document.createElement("div");
    track.id = "hp-bar-track";
    track.style.cssText = [
      "width:100%","height:14px","border-radius:7px",
      "background:rgba(255,255,255,0.15)","overflow:hidden",
      "border:1px solid rgba(255,255,255,0.25)",
      "box-shadow:0 0 6px rgba(255,60,60,0.5)"
    ].join(";");

    const fill = document.createElement("div");
    fill.id = "hp-bar-fill";
    fill.style.cssText = [
      "height:100%","width:100%",
      "background:linear-gradient(90deg,#a6e02c,#67d7f0)",
      "transition:width 0.25s ease,background 0.25s ease"
    ].join(";");
    track.appendChild(fill);

    const label = document.createElement("div");
    label.id = "hp-bar-label";
    label.style.cssText = [
      "font-family:monospace","font-size:0.7rem","font-weight:bold",
      "color:#fff","text-shadow:0 0 6px rgba(255,60,60,0.8)","letter-spacing:0.05em"
    ].join(";");

    el.appendChild(track);
    el.appendChild(label);
    document.body.appendChild(el);
  }
  // Show in all modes when in game
  const show = isInGame();
  el.style.display = show ? "flex" : "none";

  const pct = Math.max(0, Math.min(100, (currentHP / MAX_HP) * 100));
  const fill = document.getElementById("hp-bar-fill");
  const label = document.getElementById("hp-bar-label");
  if (fill) {
    fill.style.width = pct + "%";
    fill.style.background = pct > 50
      ? "linear-gradient(90deg,#a6e02c,#67d7f0)"
      : pct > 20
        ? "linear-gradient(90deg,#ff8844,#ffd700)"
        : "linear-gradient(90deg,#ff2222,#ff4444)";
  }
  if (label) label.textContent = `${Math.max(0, Math.round(currentHP))} / ${MAX_HP} HP`;
}

function loseHeart() {
  if (!isInGame()) return;
  const dmg = 10 + Math.floor(Math.random() * 11); // random 10-20 (inclusive)
  currentHP = Math.max(0, currentHP - dmg);
  renderHearts();
  // Flash screen red + bomb room warning pulse
  const flash = document.createElement("div");
  flash.style.cssText = "position:fixed;inset:0;background:rgba(255,0,0,0.25);z-index:9998;pointer-events:none;animation:heartFlash 0.4s ease forwards";
  document.body.appendChild(flash);
  if (!document.getElementById("heartFlashStyle")) {
    const s = document.createElement("style");
    s.id = "heartFlashStyle";
    s.textContent = "@keyframes heartFlash{from{opacity:1}to{opacity:0}}";
    document.head.appendChild(s);
  }
  // Bomb warning: briefly override body border glow
  document.body.classList.remove('bomb-warning');
  void document.body.offsetWidth;
  document.body.classList.add('bomb-warning');
  setTimeout(() => flash.remove(), 400);
  setTimeout(() => document.body.classList.remove('bomb-warning'), 600);
  if (currentHP <= 0) endGame();
}

function incrementScore(inc) {
  if (isInGame()) {
    state.game.score += inc;
    if (state.game.score < 0) {
      state.game.score = 0;
    }
    renderScoreHud();
  }
}

function setCubeCount(count) {
  state.game.cubeCount = count;
  renderScoreHud();
}

function incrementCubeCount(inc) {
  if (isInGame()) {
    state.game.cubeCount += inc;
    renderScoreHud();
  }
}

//////////////////
// GAME ACTIONS //
//////////////////

// ── Room / Hall Color Themes ─────────────────────────────────────────────────
function updateRoomTheme(mode) {
  document.body.classList.remove('room-menu','room-ranked','room-casual','room-chaos','room-gameover');
  if (mode === 'gameover') {
    document.body.classList.add('room-gameover');
  } else if (mode === GAME_MODE_RANKED) {
    document.body.classList.add('room-ranked');
  } else if (mode === GAME_MODE_CHAOS) {
    document.body.classList.add('room-chaos');
  } else if (mode === GAME_MODE_ANTI_LOSE || mode === GAME_MODE_CASUAL) {
    document.body.classList.add('room-casual');
  } else {
    // main menu / default
    document.body.classList.add('room-menu');
  }
  const world = getSelectedWorld();
  document.body.classList.remove('world-grasslands','world-desert','world-volcano','world-glacier');
  document.body.classList.add(world.backgroundClass || 'world-grasslands');
}

// Initialise to menu theme
updateRoomTheme('menu');

function setGameMode(mode) {
  state.game.mode = mode;
  updateRoomTheme(mode);
}

// ── CHAOS MODE ─────────────────────────────────────────────────────────────
// Chaos Mode keeps the exact same gameplay rules as Normal Mode. The chaos is
// visual only: the 3D scene gets temporary, harmless effects while cube
// spawning, movement, bombs, score, and difficulty stay unchanged.
const chaosObjects = [];
const chaosEvents = [
  { id: "spin",   label: "🌀 3D SPIN STORM", duration: 5200 },
  { id: "burst",  label: "💥 3D CUBE BURST", duration: 4200 },
  { id: "glitch", label: "⚡ 3D GLITCH", duration: 3600 },
  { id: "rainbow",label: "🌈 3D COLOR SHIFT", duration: 6200 }
];
let chaosEvent = null;
let chaosEventRemaining = 0;
let chaosNextEvent = 6500;
let chaosBannerEl = null;
let chaosVisualClock = 0;

function renderChaosBanner() {
  if (!isChaosGame()) {
    if (chaosBannerEl) chaosBannerEl.style.display = "none";
    return;
  }
  if (!chaosBannerEl) {
    chaosBannerEl = document.createElement("div");
    chaosBannerEl.id = "chaos-event-banner";
    chaosBannerEl.style.cssText = [
      "position:fixed","left:50%","top:82px","transform:translateX(-50%)",
      "z-index:998","pointer-events:none","padding:7px 14px","border-radius:999px",
      "font:800 12px/1 monospace","letter-spacing:.12em","color:#fff",
      "background:rgba(10,15,25,.72)","border:1px solid rgba(255,255,255,.35)",
      "box-shadow:0 0 22px rgba(103,215,240,.45)","backdrop-filter:blur(8px)"
    ].join(";");
    document.body.appendChild(chaosBannerEl);
  }
  chaosBannerEl.style.display = chaosEvent ? "block" : "none";
  if (chaosEvent) chaosBannerEl.textContent = `${chaosEvent.label}  ${Math.ceil(chaosEventRemaining / 1000)}s`;
}

function resetChaos() {
  chaosEvent = null;
  chaosEventRemaining = 0;
  chaosNextEvent = 6500;
  chaosVisualClock = 0;
  while (chaosObjects.length) chaosObjects.pop().reset();
  document.body.classList.remove("chaos-spin", "chaos-glitch", "chaos-rainbow");
  if (canvas) canvas.style.transform = "";
  if (canvas) canvas.style.filter = "";
  renderChaosBanner();
}

function startChaosEvent() {
  chaosEvent = pickOne(chaosEvents);
  chaosEventRemaining = chaosEvent.duration;
  if (chaosEvent.id === "spin") spawnChaosCubes(9, "orbit");
  if (chaosEvent.id === "burst") spawnChaosCubes(16, "burst");
  if (chaosEvent.id === "glitch") spawnChaosCubes(7, "glitch");
  if (chaosEvent.id === "rainbow") spawnChaosCubes(11, "rainbow");
  renderChaosBanner();
}

function spawnChaosCubes(count, type) {
  const size = type === "burst" ? 10 : 14;
  const model = optimizeModel(makeCubeModel({ scale: size }));
  const width = canvas.clientWidth || canvas.width || 900;
  const height = canvas.clientHeight || canvas.height || 700;
  const colors = [BLUE, GREEN, PINK, ORANGE, RED];

  for (let i = 0; i < count; i++) {
    const o = new Entity({ model, color: pickOne(colors), wireframe: type === "glitch" });
    o.chaosType = type;
    o.life = random(2200, 5200);
    o.x = random(-width * 0.42, width * 0.42);
    o.y = random(-height * 0.25, height * 0.35);
    o.z = random(-250, 120);
    o.xD = type === "burst" ? random(-5, 5) : random(-1.2, 1.2);
    o.yD = type === "burst" ? random(-5, 5) : random(-1.5, 1.5);
    o.zD = random(-1.2, 1.2);
    o.rotateXD = random(-0.18, 0.18);
    o.rotateYD = random(-0.22, 0.22);
    o.rotateZD = random(-0.18, 0.18);
    o.transform();
    o.project();
    chaosObjects.push(o);
  }
}

function tickChaos(simTime) {
  if (!isChaosGame() || !isInGame()) {
    if (chaosEvent || chaosObjects.length) resetChaos();
    return;
  }

  chaosVisualClock += simTime;
  if (!chaosEvent) {
    chaosNextEvent -= simTime;
    if (chaosNextEvent <= 0) startChaosEvent();
  } else {
    chaosEventRemaining -= simTime;
    if (chaosEventRemaining <= 0) {
      chaosEvent = null;
      chaosNextEvent = random(4500, 8500);
      document.body.classList.remove("chaos-spin", "chaos-glitch", "chaos-rainbow");
      if (canvas) canvas.style.transform = "";
      if (canvas) canvas.style.filter = "";
    }
  }

  if (chaosEvent?.id === "spin") document.body.classList.add("chaos-spin");
  else document.body.classList.remove("chaos-spin");
  if (chaosEvent?.id === "glitch") document.body.classList.add("chaos-glitch");
  else document.body.classList.remove("chaos-glitch");
  if (chaosEvent?.id === "rainbow") document.body.classList.add("chaos-rainbow");
  else document.body.classList.remove("chaos-rainbow");

  if (canvas && chaosEvent?.id === "glitch") {
    const j = Math.sin(chaosVisualClock * 0.11) * 3;
    canvas.style.transform = `translate(${j.toFixed(1)}px, ${(Math.cos(chaosVisualClock * 0.17) * 2).toFixed(1)}px)`;
  }

  renderChaosBanner();

  for (let i = chaosObjects.length - 1; i >= 0; i--) {
    const o = chaosObjects[i];
    o.life -= simTime;
    const step = simTime / 16.67;
    if (o.chaosType === "orbit") {
      o.x += o.xD * step + Math.sin(chaosVisualClock * 0.006 + i) * 0.9;
      o.y += o.yD * step + Math.cos(chaosVisualClock * 0.006 + i) * 0.9;
      o.rotateY += 0.035 * step;
    } else {
      o.x += o.xD * step;
      o.y += o.yD * step;
    }
    o.z += o.zD * step;
    o.rotateX += o.rotateXD * step;
    o.rotateY += o.rotateYD * step;
    o.rotateZ += o.rotateZD * step;
    o.transform();
    o.project();
    if (o.life <= 0) { chaosObjects.splice(i, 1); o.reset(); }
  }
}

function resetGame() {
  resetAllTargets();
  resetChaos();
  state.game.time = 0;
  resetAllCooldowns();
  setScore(0);
  setCubeCount(0);
  spawnTime = getSpawnDelay();
  // Reset combo
  comboCount = 0;
  clearTimeout(comboTimer);
  const comboEl = document.getElementById("combo-label");
  if (comboEl) comboEl.style.opacity = "0";
  // Reset hearts / HP
  hearts = MAX_HEARTS;
  currentHP = MAX_HP;
  renderHearts();
}

function pauseGame() {
  isInGame() && setActiveMenu(MENU_PAUSE);
}

function resumeGame() {
  isPaused() && setActiveMenu(null);
}

function endGame() {
  if (state.game.mode === GAME_MODE_RANKED && window.cubeGameTimerRecord?.stop) {
    window.cubeGameTimerRecord.stop();
  }
  handleCanvasPointerUp();
  resetAllTargets(); // clear cubes from screen immediately
  if (isNewHighScore()) {
    setHighScore(state.game.score);
  }
  // Apply the selected difficulty's score multiplier to the completed run.
  const difficultySettings = getGameplaySettings();
  if (difficultySettings.scoreMult !== 1) {
    state.game.score = Math.floor(state.game.score * difficultySettings.scoreMult);
    renderScoreHud();
  }

  // Save score to logged-in user profile
  const rankLbl = document.getElementById("scoreRankLbl");
  if (rankLbl) rankLbl.textContent = ""; // clear any rank shown from a previous run
  try {
    const user = JSON.parse(localStorage.getItem("cg_current_user"));
    if (user) {
      const finalScore = state.game.score;
      user.highScore    = Math.max(user.highScore || 0, finalScore);
      user.totalGames   = (user.totalGames || 0) + 1;
      user.lastScore    = finalScore;
      user.lastSeen     = Date.now();
      localStorage.setItem("cg_current_user", JSON.stringify(user));
      // Also update in the users registry (registered players only)
      if (!user.isGuest) {
        try {
          const users = JSON.parse(localStorage.getItem("cg_users")) || {};
          if (users[user.username.toLowerCase()]) {
            users[user.username.toLowerCase()] = user;
            localStorage.setItem("cg_users", JSON.stringify(users));
          }
        } catch(e) {}
      }
      // Report this run's score to the global leaderboard (see
      // server.js's /api/leaderboard/submit — server only keeps it if
      // it beats the player's stored best, a lower score never
      // overwrites it) and show the resulting rank on the game-over
      // screen. Guests are reported too, under whichever nickname they
      // picked on the guest screen, so their runs show up on the board.
      try {
        if (window.CGLeaderboard) {
          window.CGLeaderboard.submitScore(user.username, finalScore).then((info) => {
            window.CGLeaderboard.renderRankLabel(document.getElementById("scoreRankLbl"), info);
          });
        }
      } catch(e) {}
    }
  } catch(e) {}

  // Weekend-only win boost: Sat 2x/4x, Sun 8x/16x.
  let winBoostInfo = { day: 0, multiplier: 1, active: false };
  try {
    if (window.WinBoostSystem) {
      winBoostInfo = window.WinBoostSystem.beginWin();
    }
  } catch(e) {}

  // Trophy / Season Pass update
  try {
    if (window.CGTrophies) {
      const trophyInfo = window.CGTrophies.applyMatchResult(state.game.score, winBoostInfo);
      window.CGTrophies.renderMatchResult(trophyInfo, winBoostInfo);
    }
  } catch(e) {}

  // XP update (independent of trophies — see progression-game-bridge.js)
  try {
    if (window.CGXP) {
      const xpInfo = window.CGXP.applyMatchResult(state.game.score, winBoostInfo);
      window.CGXP.renderMatchResult(xpInfo);
    }
  } catch(e) {}

  // Coins earned from a win are boosted by the same multiplier.
  try {
    if (window.CGCoins) {
      window.CGCoins.applyMatchResult(winBoostInfo);
    }
  } catch(e) {}
  // Mission progress update (games played / best score / lifetime score —
  // see progression-game-bridge.js). Chests now come from missions instead
  // of the old passive spawn timer.
  try {
    if (window.CGMissions) {
      const missionInfo = window.CGMissions.applyMatchResult(state.game.score);
      window.CGMissions.renderMatchResult(missionInfo);
    }
  } catch(e) {}
  setActiveMenu(MENU_SCORE);
}

////////////////////////
// KEYBOARD SHORTCUTS //
////////////////////////

window.addEventListener("keydown", (event) => {
  if (event.key === "p") {
    isPaused() ? resumeGame() : pauseGame();
  }
});

// tick.js
// ============================================================================
// ============================================================================

let spawnTime = 0;
const maxSpawnX = 450;
const pointerDelta = { x: 0, y: 0 };
const pointerDeltaScaled = { x: 0, y: 0 };

// Temp slowmo state. Should be relocated once this stabilizes.
const slowmoDuration = 1500;
let slowmoRemaining = 0;
let spawnExtra = 0;
const spawnExtraDelay = 300;
let targetSpeed = 1;

function tick(width, height, simTime, simSpeed, lag) {
  PERF_START("frame");
  PERF_START("tick");

  state.game.time += simTime;

  tickChaos(simTime);

  // Session time limit check (normal mode)
  tickSessionTimer();

  if (window._cgFreezeActive) {
    targetSpeed = 0;
  } else if (slowmoRemaining > 0) {
    slowmoRemaining -= simTime;
    if (slowmoRemaining < 0) {
      slowmoRemaining = 0;
    }
    targetSpeed = pointerIsDown ? 0.075 : 0.3;
  } else {
    const menuPointerDown = isMenuVisible() && pointerIsDown;
    // Chaos mode is intentionally a little slower so the denser battlefield
    // remains challenging without becoming unfair.
    const chaosSpeedMultiplier = isChaosGame() ? 0.82 : 1;
    targetSpeed = (menuPointerDown ? 0.025 : 1) * chaosSpeedMultiplier;
  }

  renderSlowmoStatus(slowmoRemaining / slowmoDuration);

  gameSpeed += ((targetSpeed - gameSpeed) / 22) * lag;
  gameSpeed = clamp(gameSpeed, 0, 1);

  const centerX = width / 2;
  const centerY = height / 2;

  const simAirDrag = 1 - airDrag * simSpeed;
  const simAirDragSpark = 1 - airDragSpark * simSpeed;

  // Pointer Tracking
  // -------------------

  // Compute speed and x/y deltas.
  // There is also a "scaled" variant taking game speed into account. This serves two purposes:
  //  - Lag won't create large spikes in speed/deltas
  //  - In slow mo, speed is increased proportionately to match "reality". Without this boost,
  //    it feels like your actions are dampened in slow mo.
  const forceMultiplier = 1 / (simSpeed * 0.75 + 0.25);
  pointerDelta.x = 0;
  pointerDelta.y = 0;
  pointerDeltaScaled.x = 0;
  pointerDeltaScaled.y = 0;
  const lastPointer = touchPoints[touchPoints.length - 1];

  if (pointerIsDown && lastPointer && !lastPointer.touchBreak) {
    pointerDelta.x = pointerScene.x - lastPointer.x;
    pointerDelta.y = pointerScene.y - lastPointer.y;
    pointerDeltaScaled.x = pointerDelta.x * forceMultiplier;
    pointerDeltaScaled.y = pointerDelta.y * forceMultiplier;
  }
  const pointerSpeed = Math.hypot(pointerDelta.x, pointerDelta.y);
  const pointerSpeedScaled = pointerSpeed * forceMultiplier;

  // Track points for later calculations, including drawing trail.
  touchPoints.forEach((p) => (p.life -= simTime));

  if (pointerIsDown) {
    touchPoints.push({
      x: pointerScene.x,
      y: pointerScene.y,
      life: touchPointLife
    });
  }

  while (touchPoints[0] && touchPoints[0].life <= 0) {
    touchPoints.shift();
  }

  // Entity Manipulation
  // --------------------
  PERF_START("entities");

  // Spawn targets
  spawnTime -= simTime;
  if (spawnTime <= 0) {
    const maxAnti  = window._cgMaxAntiTargets  || 4;
    const extraMax = window._cgSpawnExtraMax !== undefined ? window._cgSpawnExtraMax : 1;
    if (spawnExtra > 0) {
      spawnExtra--;
      spawnTime = spawnExtraDelay;
    } else {
      spawnTime = getSpawnDelay();
      if (isAntiLoseGame() && extraMax > 0 && targets.length < maxAnti - 1) {
        spawnExtra = Math.max(spawnExtra, 1);
      }
    }
    // Only spawn if under cap
    const underCap = !isAntiLoseGame() || targets.length < maxAnti;
    if (underCap) {
      // Normal mode spawns one target. Chaos can throw several 3D targets into
      // the arena at once, while still respecting the anti-lose cap.
      const spawnCount = isChaosGame() ? (Math.random() < 0.58 ? 2 : 1) : 1;
      const spawnRadius = Math.min(centerX * 0.8, maxSpawnX);
      for (let si = 0; si < spawnCount; si++) {
        const target = getTarget();
        target.x = Math.random() * spawnRadius * 2 - spawnRadius;
        target.y = target.isSantaAtomicHazard ? -targetHitRadius * 2 : centerY + targetHitRadius * 2;
        target.z = Math.random() * targetRadius * 2 - targetRadius;
        target.xD = Math.random() * ((target.x * -2) / 120);
        target.yD = target.isSantaAtomicHazard ? (7 + Math.random() * 3) : (isChaosGame() ? -(16 + Math.random() * 14) : -20);
        if (isChaosGame()) {
          // Different launch directions make the 3D field unpredictable.
          target.xD += random(-5, 5);
          target.zD += random(-2.5, 2.5);
          target.rotateXD += random(-0.12, 0.12);
          target.rotateYD += random(-0.16, 0.16);
          target.rotateZD += random(-0.12, 0.12);
        }
        targets.push(target);
      }
    } // end underCap
  }

  // Animate targets and remove when offscreen
  const leftBound = -centerX + targetRadius;
  const rightBound = centerX - targetRadius;
  const ceiling = -centerY - 120;
  const boundDamping = 0.4;

  targetLoop: for (let i = targets.length - 1; i >= 0; i--) {
    const target = targets[i];
    target.x += target.xD * simSpeed;
    target.y += target.yD * simSpeed;
    target.z += target.zD * simSpeed;

    if (target.y < ceiling) {
      target.y = ceiling;
      target.yD = 0;
    }

    if (target.x < leftBound) {
      target.x = leftBound;
      target.xD *= -boundDamping;
    } else if (target.x > rightBound) {
      target.x = rightBound;
      target.xD *= -boundDamping;
    }

    if (target.z < backboardZ) {
      target.z = backboardZ;
      target.zD *= -boundDamping;
    }

    target.yD += gravity * simSpeed;
    target.rotateX += target.rotateXD * simSpeed;
    target.rotateY += target.rotateYD * simSpeed;
    target.rotateZ += target.rotateZD * simSpeed;
    target.transform();
    target.project();

    // Remove if offscreen
    if (target.y > centerY + targetHitRadius * 2) {
      targets.splice(i, 1);
      returnTarget(target);
      if (isInGame()) {
        // Every mode: a cube falling off-screen = instant game over (like Brawl Stars)
        if (!target.isBomb) {
          // Flash red, then end game
          const flash = document.createElement("div");
          flash.style.cssText = "position:fixed;inset:0;background:rgba(255,30,30,0.38);z-index:9999;pointer-events:none;animation:heartFlash 0.45s ease forwards";
          document.body.appendChild(flash);
          setTimeout(() => flash.remove(), 600);
          endGame();
        }
        // Missing a bomb = no penalty (dodged it!)
      }
      continue;
    }

    // If pointer is moving really fast, we want to hittest multiple points along the path.
    // We can't use scaled pointer speed to determine this, since we care about actual screen
    // distance covered.
    const hitTestCount = Math.ceil((pointerSpeed / targetRadius) * 2);
    // Start loop at `1` and use `<=` check, so we skip 0% and end up at 100%.
    // This omits the previous point position, and includes the most recent.
    for (let ii = 1; ii <= hitTestCount; ii++) {
      const percent = 1 - ii / hitTestCount;
      const hitX = pointerScene.x - pointerDelta.x * percent;
      const hitY = pointerScene.y - pointerDelta.y * percent;
      const distance = Math.hypot(
        hitX - target.projected.x,
        hitY - target.projected.y
      );

      if (distance <= targetHitRadius) {
        // Hit! (though we don't want to allow hits on multiple sequential frames)
        if (!target.hit) {
          target.hit = true;

          target.xD += pointerDeltaScaled.x * hitDampening;
          target.yD += pointerDeltaScaled.y * hitDampening;
          target.rotateXD += pointerDeltaScaled.y * 0.001;
          target.rotateYD += pointerDeltaScaled.x * 0.001;

          const sparkSpeed = 7 + pointerSpeedScaled * 0.125;

          if (pointerSpeedScaled > minPointerSpeed) {
            target.health--;
            if (!target.isBomb) incrementScore(10);

            if (target.health <= 0) {
              if (target.isBomb) {
                // Bomb cut — lose a heart in normal mode
                sparkBurst(hitX, hitY, 12, sparkSpeed * 1.4);
                targets.splice(i, 1);
                returnTarget(target);
                if (state.game.mode === GAME_MODE_RANKED || state.game.mode === GAME_MODE_ANTI_LOSE || state.game.mode === GAME_MODE_CASUAL || isChaosGame()) loseHeart();
              } else {
                if (target.isChristmasPresent && window.CGChristmasEvent?.onPresentSliced) {
                  window.CGChristmasEvent.onPresentSliced();
                }
                incrementCubeCount(1);
                triggerCombo();
                createBurst(target, forceMultiplier);
                sparkBurst(hitX, hitY, 8, sparkSpeed);
                // Normal mode: 15% chance to gain a heart on cube kill
                if (state.game.mode === GAME_MODE_RANKED && currentHP < MAX_HP && Math.random() < 0.15) {
                  currentHP = Math.min(MAX_HP, currentHP + 15);
                  renderHearts();
                  showComboLabel("+15 HP");
                }
                if (target.wireframe) {
                  slowmoRemaining = slowmoDuration;
                  spawnTime = 0;
                  spawnExtra = 2;
                }
                targets.splice(i, 1);
                returnTarget(target);
              }
            } else {
              sparkBurst(hitX, hitY, 8, sparkSpeed);
              glueShedSparks(target);
              updateTargetHealth(target, 0);
            }
          } else {
            incrementScore(5);
            sparkBurst(hitX, hitY, 3, sparkSpeed);
          }
        }
        // Break the current loop and continue the outer loop.
        // This skips to processing the next target.
        continue targetLoop;
      }
    }

    // This code will only run if target hasn't been "hit".
    target.hit = false;
  }

  // Animate fragments and remove when offscreen.
  const fragBackboardZ = backboardZ + fragRadius;
  // Allow fragments to move off-screen to sides for a while, since shadows are still visible.
  const fragLeftBound = -width;
  const fragRightBound = width;

  for (let i = frags.length - 1; i >= 0; i--) {
    const frag = frags[i];
    frag.x += frag.xD * simSpeed;
    frag.y += frag.yD * simSpeed;
    frag.z += frag.zD * simSpeed;

    frag.xD *= simAirDrag;
    frag.yD *= simAirDrag;
    frag.zD *= simAirDrag;

    if (frag.y < ceiling) {
      frag.y = ceiling;
      frag.yD = 0;
    }

    if (frag.z < fragBackboardZ) {
      frag.z = fragBackboardZ;
      frag.zD *= -boundDamping;
    }

    frag.yD += gravity * simSpeed;
    frag.rotateX += frag.rotateXD * simSpeed;
    frag.rotateY += frag.rotateYD * simSpeed;
    frag.rotateZ += frag.rotateZD * simSpeed;
    frag.transform();
    frag.project();

    // Removal conditions
    if (
      // Bottom of screen
      frag.projected.y > centerY + targetHitRadius ||
      // Sides of screen
      frag.projected.x < fragLeftBound ||
      frag.projected.x > fragRightBound ||
      // Too close to camera
      frag.z > cameraFadeEndZ
    ) {
      frags.splice(i, 1);
      returnFrag(frag);
      continue;
    }
  }

  // 2D sparks
  for (let i = sparks.length - 1; i >= 0; i--) {
    const spark = sparks[i];
    spark.life -= simTime;
    if (spark.life <= 0) {
      sparks.splice(i, 1);
      returnSpark(spark);
      continue;
    }
    spark.x += spark.xD * simSpeed;
    spark.y += spark.yD * simSpeed;
    spark.xD *= simAirDragSpark;
    spark.yD *= simAirDragSpark;
    spark.yD += gravity * simSpeed;
  }

  PERF_END("entities");

  // 3D transforms
  // -------------------

  PERF_START("3D");

  // Aggregate all scene vertices/polys
  allVertices.length = 0;
  allPolys.length = 0;
  allShadowVertices.length = 0;
  allShadowPolys.length = 0;
  targets.forEach((entity) => {
    allVertices.push(...entity.vertices);
    allPolys.push(...entity.polys);
    allShadowVertices.push(...entity.shadowVertices);
    allShadowPolys.push(...entity.shadowPolys);
  });

  chaosObjects.forEach((entity) => {
    allVertices.push(...entity.vertices);
    allPolys.push(...entity.polys);
    allShadowVertices.push(...entity.shadowVertices);
    allShadowPolys.push(...entity.shadowPolys);
  });

  frags.forEach((entity) => {
    allVertices.push(...entity.vertices);
    allPolys.push(...entity.polys);
    allShadowVertices.push(...entity.shadowVertices);
    allShadowPolys.push(...entity.shadowPolys);
  });

  // Scene calculations/transformations
  allPolys.forEach((p) => computePolyNormal(p, "normalWorld"));
  allPolys.forEach(computePolyDepth);
  allPolys.sort((a, b) => b.depth - a.depth);

  // Perspective projection
  allVertices.forEach(projectVertex);

  allPolys.forEach((p) => computePolyNormal(p, "normalCamera"));

  PERF_END("3D");

  PERF_START("shadows");

  // Rotate shadow vertices to light source perspective
  transformVertices(
    allShadowVertices,
    allShadowVertices,
    0,
    0,
    0,
    TAU / 8,
    0,
    0,
    1,
    1,
    1
  );

  allShadowPolys.forEach((p) => computePolyNormal(p, "normalWorld"));

  const shadowDistanceMult = Math.hypot(1, 1);
  const shadowVerticesLength = allShadowVertices.length;
  for (let i = 0; i < shadowVerticesLength; i++) {
    const distance = allVertices[i].z - backboardZ;
    allShadowVertices[i].z -= shadowDistanceMult * distance;
  }
  transformVertices(
    allShadowVertices,
    allShadowVertices,
    0,
    0,
    0,
    -TAU / 8,
    0,
    0,
    1,
    1,
    1
  );
  allShadowVertices.forEach(projectVertex);

  PERF_END("shadows");

  PERF_END("tick");
}

// draw.js
// ============================================================================
// ============================================================================

function draw(ctx, width, height, viewScale) {
  PERF_START("draw");

  const halfW = width / 2;
  const halfH = height / 2;

  // 3D Polys
  // ---------------
  ctx.lineJoin = "bevel";

  PERF_START("drawShadows");
  ctx.fillStyle = shadowColor;
  ctx.strokeStyle = shadowColor;
  allShadowPolys.forEach((p) => {
    if (p.wireframe) {
      ctx.lineWidth = 2;
      ctx.beginPath();
      const { vertices } = p;
      const vCount = vertices.length;
      const firstV = vertices[0];
      ctx.moveTo(firstV.x, firstV.y);
      for (let i = 1; i < vCount; i++) {
        const v = vertices[i];
        ctx.lineTo(v.x, v.y);
      }
      ctx.closePath();
      ctx.stroke();
    } else {
      ctx.beginPath();
      const { vertices } = p;
      const vCount = vertices.length;
      const firstV = vertices[0];
      ctx.moveTo(firstV.x, firstV.y);
      for (let i = 1; i < vCount; i++) {
        const v = vertices[i];
        ctx.lineTo(v.x, v.y);
      }
      ctx.closePath();
      ctx.fill();
    }
  });
  PERF_END("drawShadows");

  PERF_START("drawPolys");

  allPolys.forEach((p) => {
    if (!p.wireframe && p.normalCamera.z < 0) return;

    if (p.strokeWidth !== 0) {
      ctx.lineWidth =
        p.normalCamera.z < 0 ? p.strokeWidth * 0.5 : p.strokeWidth;
      ctx.strokeStyle =
        p.normalCamera.z < 0 ? p.strokeColorDark : p.strokeColor;
    }

    const { vertices } = p;
    const lastV = vertices[vertices.length - 1];
    const fadeOut = p.middle.z > cameraFadeStartZ;

    if (!p.wireframe) {
      const normalLight = p.normalWorld.y * 0.5 + p.normalWorld.z * -0.5;
      const lightness =
        normalLight > 0
          ? 0.1
          : ((normalLight ** 32 - normalLight) / 2) * 0.9 + 0.1;
      ctx.fillStyle = shadeColor(p.color, lightness);
    }

    // Fade out polys close to camera. `globalAlpha` must be reset later.
    if (fadeOut) {
      // If polygon gets really close to camera (outside `cameraFadeRange`) the alpha
      // can go negative, which has the appearance of alpha = 1. So, we'll clamp it at 0.
      ctx.globalAlpha = Math.max(
        0,
        1 - (p.middle.z - cameraFadeStartZ) / cameraFadeRange
      );
    }

    ctx.beginPath();
    ctx.moveTo(lastV.x, lastV.y);
    for (let v of vertices) {
      ctx.lineTo(v.x, v.y);
    }

    if (!p.wireframe) {
      ctx.fill();
    }
    if (p.strokeWidth !== 0) {
      ctx.stroke();
    }

    if (fadeOut) {
      ctx.globalAlpha = 1;
    }
  });
  PERF_END("drawPolys");

  PERF_START("draw2D");

  // 2D Sparks
  // ---------------
  ctx.strokeStyle = sparkColor;
  ctx.lineWidth = sparkThickness;
  ctx.beginPath();
  sparks.forEach((spark) => {
    ctx.moveTo(spark.x, spark.y);
    // Shrink sparks to zero length as they die.
    // Speed up shrinking as life approaches 0 (root curve).
    // Note that sparks already get smaller over time as their speed slows
    // down from damping. So this is like a double scale down. To counter this
    // a bit and keep the sparks larger for longer, we'll also increase the scale
    // a bit after applying the root curve.
    const scale = (spark.life / spark.maxLife) ** 0.5 * 1.5;
    ctx.lineTo(spark.x - spark.xD * scale, spark.y - spark.yD * scale);
  });
  ctx.stroke();

  // Touch Strokes
  // ---------------

  ctx.strokeStyle = touchTrailColor;
  const touchPointCount = touchPoints.length;
  for (let i = 1; i < touchPointCount; i++) {
    const current = touchPoints[i];
    const prev = touchPoints[i - 1];
    if (current.touchBreak || prev.touchBreak) {
      continue;
    }
    const scale = current.life / touchPointLife;
    ctx.lineWidth = scale * touchTrailThickness;
    ctx.beginPath();
    ctx.moveTo(prev.x, prev.y);
    ctx.lineTo(current.x, current.y);
    ctx.stroke();
  }

  PERF_END("draw2D");

  PERF_END("draw");
  PERF_END("frame");

  // Display performance updates.
  PERF_UPDATE();
}

// canvas.js
// ============================================================================
// ============================================================================

function setupCanvases() {
  const ctx = canvas.getContext("2d");
  const dpr = window.devicePixelRatio || 1;
  let viewScale;
  let width, height;

  function applyResize() {
    // Use screen dimensions (never changes) instead of window dimensions
    // This prevents any resize jitter from browser UI, address bar, etc.
    const w = screen.width  > window.innerWidth  ? window.innerWidth  : screen.width;
    const h = screen.height > window.innerHeight ? window.innerHeight : screen.height;
    viewScale = h / 1000;
    width  = w / viewScale;
    height = h / viewScale;
    canvas.width        = w * dpr;
    canvas.height       = h * dpr;
    canvas.style.width  = w + "px";
    canvas.style.height = h + "px";
  }

  // Set size ONCE on load — never touch it again
  applyResize();

  // Expose viewScale for particle system coordinate mapping
  Object.defineProperty(window, "_cgViewScale", { get: () => viewScale });
  Object.defineProperty(window, "_cgHalfW",     { get: () => width  / 2 });
  Object.defineProperty(window, "_cgHalfH",     { get: () => height / 2 });

  // Run game loop
  let lastTimestamp = 0;

  // ── Adaptive performance ─────────────────────────────────────────────────
  // Measure real FPS over first 90 frames, then lock settings for the session
  let perfSamples = [];
  let perfTier = "high"; // "high" | "mid" | "low"
  let perfLocked = false;

  function applyPerfTier(tier) {
    perfTier = tier;
    perfLocked = true;
    if (tier === "low") {
      // Weak device — reduce everything
      window._cgMaxAntiTargets  = 3;
      window._cgMaxFrags        = 20;
      window._cgSpawnExtraMax   = 0; // no extra cubes
    } else if (tier === "mid") {
      window._cgMaxAntiTargets  = 4;
      window._cgMaxFrags        = 40;
      window._cgSpawnExtraMax   = 1;
    } else {
      window._cgMaxAntiTargets  = 6;
      window._cgMaxFrags        = 80;
      window._cgSpawnExtraMax   = 1;
    }
  }

  // Start with mid defaults until measured
  applyPerfTier("mid");
  perfLocked = false; // allow re-locking after measurement

  function measurePerf(frameTime) {
    if (perfLocked) return;
    if (frameTime > 0 && frameTime < 500) perfSamples.push(frameTime);
    if (perfSamples.length >= 90) {
      const avg = perfSamples.reduce((a, b) => a + b, 0) / perfSamples.length;
      const fps = 1000 / avg;
      if      (fps >= 50) applyPerfTier("high");
      else if (fps >= 30) applyPerfTier("mid");
      else                applyPerfTier("low");
    }
  }

  function frameHandler(timestamp) {
    let frameTime = timestamp - lastTimestamp;
    lastTimestamp = timestamp;

    // always queue another frame
    raf();

    // If game is paused, in the main menu, or on the score/game-over screen,
    // skip all game logic and drawing.
    if (isPaused() || state.menus.active === MENU_MAIN || state.menus.active === MENU_SCORE) return;

    // Measure device performance during first 90 frames
    measurePerf(frameTime);

    // make sure negative time isn't reported (first frame can be whacky)
    if (frameTime < 0) {
      frameTime = 17;
    }
    // cap minimum framerate to 15fps[~68ms]
    else if (frameTime > 68) {
      frameTime = 68;
    }

    const halfW = width / 2;
    const halfH = height / 2;

    // Convert pointer position from screen to scene coords.
    pointerScene.x = pointerScreen.x / viewScale - halfW;
    pointerScene.y = pointerScreen.y / viewScale - halfH;

    const lag = frameTime / 16.6667;
    const simTime = gameSpeed * frameTime;
    const simSpeed = gameSpeed * lag;
    tick(width, height, simTime, simSpeed, lag);

    // Auto clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Auto scale drawing for high res displays, and incorporate `viewScale`.
    // Also shift canvas so (0, 0) is the middle of the screen.
    // This just works with 3D perspective projection.
    const drawScale = dpr * viewScale;
    ctx.scale(drawScale, drawScale);
    ctx.translate(halfW, halfH);
    draw(ctx, width, height, viewScale);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }
  const raf = () => requestAnimationFrame(frameHandler);
  // Start loop
  raf();
}

// interaction.js
// ============================================================================
// ============================================================================

// Interaction
// -----------------------------

function handleCanvasPointerDown(x, y) {
  if (!pointerIsDown) {
    pointerIsDown = true;
    pointerScreen.x = x;
    pointerScreen.y = y;
    // On when menus are open, point down/up toggles an interactive mode.
    // We just need to rerender the menu system for it to respond.
    if (isMenuVisible()) renderMenus();
  }
}

function handleCanvasPointerUp() {
  if (pointerIsDown) {
    pointerIsDown = false;
    touchPoints.push({
      touchBreak: true,
      life: touchPointLife
    });
    // On when menus are open, point down/up toggles an interactive mode.
    // We just need to rerender the menu system for it to respond.
    if (isMenuVisible()) renderMenus();
  }
}

function handleCanvasPointerMove(x, y) {
  if (pointerIsDown) {
    pointerScreen.x = x;
    pointerScreen.y = y;
    // Emit slash trail particles
    if (window.CubeParticles) {
      window.CubeParticles.emitSlashTrail(x, y);
    }
  }
}

// Use pointer events if available, otherwise fallback to touch events (for iOS).
if ("PointerEvent" in window) {
  canvas.addEventListener("pointerdown", (event) => {
    event.isPrimary && handleCanvasPointerDown(event.clientX, event.clientY);
  });

  canvas.addEventListener("pointerup", (event) => {
    event.isPrimary && handleCanvasPointerUp();
  });

  canvas.addEventListener("pointermove", (event) => {
    event.isPrimary && handleCanvasPointerMove(event.clientX, event.clientY);
  });

  // We also need to know if the mouse leaves the page. For this game, it's best if that
  // cancels a swipe, so essentially acts as a "mouseup" event.
  document.body.addEventListener("mouseleave", handleCanvasPointerUp);
} else {
  let activeTouchId = null;
  canvas.addEventListener("touchstart", (event) => {
    if (!pointerIsDown) {
      const touch = event.changedTouches[0];
      activeTouchId = touch.identifier;
      handleCanvasPointerDown(touch.clientX, touch.clientY);
    }
  });
  canvas.addEventListener("touchend", (event) => {
    for (let touch of event.changedTouches) {
      if (touch.identifier === activeTouchId) {
        handleCanvasPointerUp();
        break;
      }
    }
  });
  canvas.addEventListener(
    "touchmove",
    (event) => {
      for (let touch of event.changedTouches) {
        if (touch.identifier === activeTouchId) {
          handleCanvasPointerMove(touch.clientX, touch.clientY);
          event.preventDefault();
          break;
        }
      }
    },
    { passive: false }
  );
}

// index.js
// ============================================================================
// ============================================================================

setupCanvases();
// ── Premium activation (call this after payment confirmed) ──────────────────
window.activatePremium = function() {
  let user = null;
  try { user = JSON.parse(localStorage.getItem("cg_current_user")); } catch(_) {}
  if (!user) return;
  user.premiumUntil = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 days
  localStorage.setItem("cg_current_user", JSON.stringify(user));
  alert("✅ Premium activated! Enjoy unlimited Normal mode for 30 days.");
};


function unlockReward(reward){
  if(!player.rewards.includes(reward)){
    player.rewards.push(reward);
    applyRewardInGame(reward);
    console.log("Unlocked:", reward);
  }
}

function applyRewardInGame(reward){
  if(typeof playerCube !== "undefined"){
    switch(reward){
      case "trophy_red":
        playerCube.material.color.set(0xff0000);
        break;
      case "trophy_blue":
        playerCube.material.color.set(0x0000ff);
        break;
      case "trophy_legend":
        playerCube.scale.set(2,2,2);
        break;
      case "xp_speed":
        if(player.speed) player.speed += 2;
        break;
    }
  }
}
