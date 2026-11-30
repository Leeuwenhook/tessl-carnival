import { canvasFont, recordScore, theme, type CarnivalGame } from '../../carnival';

const { width: WIDTH, height: HEIGHT } = theme.canvas;

export const THROWS = 10;
/** Seconds the charge takes to fill; it then empties again, back and forth. */
export const CHARGE_TIME = 1;
/** The part of the charge meter that earns the bonus. */
export const SWEET_SPOT = { from: 0.8, to: 1 } as const;
export const BONUS = 1.5;
export const LOOP_RADIUS = { min: 12, max: 36 } as const;
/** Seconds a loop spends in the air before it lands. */
export const FLIGHT_TIME = 0.5;
export const POLE = { x: WIDTH / 2, y: HEIGHT - 20 } as const;
export const FIELD_TOP = 120;
const POLE_LENGTH = 70;
const LANES = [
  { y: 180, speed: 190, size: 14, points: 35 },
  { y: 280, speed: -130, size: 20, points: 25 },
  { y: 380, speed: 80, size: 26, points: 15 },
];
const HORSES_PER_LANE = 2;

export interface Horse {
  x: number;
  y: number;
  /** Half the horse's length in pixels. Farther horses look smaller. */
  size: number;
  /** Pixels per second; negative gallops left. */
  speed: number;
  /** Points for catching this horse, from the lane it gallops in. */
  points: number;
}

export interface Loop {
  x: number;
  y: number;
  radius: number;
  charge: number;
  /** Seconds left before the loop lands. */
  flight: number;
}

/** What a landed loop did, shown briefly where it landed. */
export interface Landing {
  x: number;
  y: number;
  points: number;
  bonus: boolean;
  age: number;
}

export interface HorseLassoState {
  horses: Horse[];
  loop: Loop | null;
  landings: Landing[];
  /** Seconds the button has been held, or null when it isn't held. */
  held: number | null;
  throwsLeft: number;
  score: number;
  phase: 'playing' | 'over';
}

export function createState(): HorseLassoState {
  const spacing = WIDTH / HORSES_PER_LANE;
  const horses = LANES.flatMap((lane, row) =>
    Array.from({ length: HORSES_PER_LANE }, (_, i) => ({
      x: spacing * i + spacing / 2 + row * 90,
      y: lane.y,
      size: lane.size,
      speed: lane.speed,
      points: lane.points,
    })),
  );
  return {
    horses,
    loop: null,
    landings: [],
    held: null,
    throwsLeft: THROWS,
    score: 0,
    phase: 'playing',
  };
}

/** The charge, from 0 to 1, after holding the button for `held` seconds. */
export function chargeLevel(held: number): number {
  const t = (held / CHARGE_TIME) % 2;
  return t <= 1 ? t : 2 - t;
}

export function inSweetSpot(charge: number): boolean {
  return charge >= SWEET_SPOT.from && charge <= SWEET_SPOT.to;
}

/** A fuller charge opens a wider loop. */
export function loopRadius(charge: number): number {
  return LOOP_RADIUS.min + (LOOP_RADIUS.max - LOOP_RADIUS.min) * charge;
}

/** The horse's points, times 1.5 and rounded up for a charge in the sweet spot. */
export function scoreForCatch(horse: Horse, charge: number): number {
  return inSweetSpot(charge) ? Math.ceil(horse.points * BONUS) : horse.points;
}

export function isCaught(loop: Loop, horse: Horse): boolean {
  return Math.hypot(loop.x - horse.x, loop.y - horse.y) <= loop.radius;
}

/** Where a loop aimed at a point lands: on the field, never behind the pole. */
export function landingPoint(aimX: number, aimY: number): { x: number; y: number } {
  return {
    x: Math.min(Math.max(aimX, 0), WIDTH),
    y: Math.min(Math.max(aimY, FIELD_TOP), POLE.y - POLE_LENGTH),
  };
}

function canThrow(state: HorseLassoState): boolean {
  return state.phase === 'playing' && state.throwsLeft > 0 && state.loop === null;
}

/** Starts charging a throw. Returns false if no throw can start. */
export function startCharge(state: HorseLassoState): boolean {
  if (!canThrow(state)) return false;
  state.held = 0;
  return true;
}

/** Throws the charged loop towards the aim point. Returns false if nothing was thrown. */
export function throwLasso(state: HorseLassoState, aimX: number, aimY: number): boolean {
  if (state.held === null || !canThrow(state)) {
    state.held = null;
    return false;
  }
  const charge = chargeLevel(state.held);
  state.loop = {
    ...landingPoint(aimX, aimY),
    radius: loopRadius(charge),
    charge,
    flight: FLIGHT_TIME,
  };
  state.held = null;
  state.throwsLeft -= 1;
  return true;
}

/** Advances the game by `dt` seconds. */
export function step(state: HorseLassoState, dt: number): void {
  for (const horse of state.horses) {
    horse.x += horse.speed * dt;
    if (horse.x > WIDTH + horse.size) horse.x = -horse.size;
    if (horse.x < -horse.size) horse.x = WIDTH + horse.size;
  }

  if (state.held !== null) state.held += dt;

  const loop = state.loop;
  if (loop) {
    loop.flight -= dt;
    if (loop.flight <= 0) {
      const horse = state.horses.find((h) => isCaught(loop, h));
      const points = horse ? scoreForCatch(horse, loop.charge) : 0;
      state.score += points;
      state.landings.push({
        x: loop.x,
        y: loop.y,
        points,
        bonus: points > 0 && inSweetSpot(loop.charge),
        age: 0,
      });
      // Send the caught horse back to the start of its lane.
      if (horse) horse.x = horse.speed > 0 ? -horse.size : WIDTH + horse.size;
      state.loop = null;
    }
  }

  for (const landing of state.landings) landing.age += dt;
  state.landings = state.landings.filter((l) => l.age < 1);

  if (state.throwsLeft === 0 && state.loop === null) state.phase = 'over';
}

function drawHorse(ctx: CanvasRenderingContext2D, horse: Horse) {
  const { colors } = theme;
  const s = horse.size;
  const facing = horse.speed > 0 ? 1 : -1;
  ctx.fillStyle = colors.wood;
  // Body, legs, neck and head.
  ctx.beginPath();
  ctx.ellipse(horse.x, horse.y, s, s * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const leg of [-0.7, -0.4, 0.4, 0.7]) {
    ctx.fillRect(horse.x + leg * s - s * 0.06, horse.y, s * 0.12, s * 0.8);
  }
  ctx.save();
  ctx.translate(horse.x + facing * s * 0.8, horse.y - s * 0.2);
  ctx.rotate(-facing * 0.9);
  ctx.fillRect(-s * 0.15, -s * 0.7, s * 0.3, s * 0.7);
  ctx.restore();
  ctx.beginPath();
  ctx.ellipse(horse.x + facing * s * 1.25, horse.y - s * 0.7, s * 0.35, s * 0.2, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.fillStyle = colors.background;
  ctx.fillRect(horse.x - facing * s * 1.15, horse.y - s * 0.2, s * 0.25, s * 0.15);
}

function draw(
  ctx: CanvasRenderingContext2D,
  state: HorseLassoState,
  aim: { x: number; y: number },
) {
  const { colors } = theme;

  // Sky, then the grassland. The theme has no green, so the field is the surface colour.
  ctx.fillStyle = colors.background;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.fillStyle = colors.surface;
  ctx.fillRect(0, FIELD_TOP, WIDTH, HEIGHT - FIELD_TOP);

  // Booth awning.
  const stripe = WIDTH / 16;
  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = i % 2 === 0 ? colors.stripeA : colors.stripeB;
    ctx.fillRect(i * stripe, 0, stripe, 40);
  }

  for (const lane of LANES) {
    ctx.fillStyle = colors.muted;
    ctx.globalAlpha = 0.3;
    ctx.fillRect(0, lane.y + lane.size * 0.8, WIDTH, 3);
  }
  ctx.globalAlpha = 1;

  for (const horse of state.horses) drawHorse(ctx, horse);

  // The pole points at the aim, with the loop at its tip until it is thrown.
  const target = landingPoint(aim.x, aim.y);
  const angle = Math.atan2(target.y - POLE.y, target.x - POLE.x);
  const tip = {
    x: POLE.x + Math.cos(angle) * POLE_LENGTH,
    y: POLE.y + Math.sin(angle) * POLE_LENGTH,
  };
  ctx.strokeStyle = colors.wood;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(POLE.x, POLE.y);
  ctx.lineTo(tip.x, tip.y);
  ctx.stroke();

  ctx.strokeStyle = colors.stripeB;
  ctx.lineWidth = 3;
  const loop = state.loop;
  if (loop) {
    // The loop flies from the tip to where it lands.
    const t = 1 - loop.flight / FLIGHT_TIME;
    const x = tip.x + (loop.x - tip.x) * t;
    const y = tip.y + (loop.y - tip.y) * t - Math.sin(t * Math.PI) * 40;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(x, y, loop.radius, loop.radius * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (state.phase === 'playing' && state.throwsLeft > 0) {
    const charge = state.held === null ? 0 : chargeLevel(state.held);
    ctx.beginPath();
    ctx.arc(tip.x, tip.y, 6 + charge * 6, 0, Math.PI * 2);
    ctx.stroke();
    // Where the loop will land.
    ctx.globalAlpha = 0.5;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.ellipse(
      target.x,
      target.y,
      loopRadius(charge),
      loopRadius(charge) * 0.6,
      0,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = 'center';
  ctx.font = canvasFont('body', 'bold');
  for (const landing of state.landings) {
    ctx.globalAlpha = 1 - landing.age;
    ctx.fillStyle = landing.points > 0 ? colors.accent : colors.danger;
    const text = landing.points > 0 ? `+${landing.points}${landing.bonus ? '!' : ''}` : 'Miss';
    ctx.fillText(text, landing.x, landing.y - 20 - landing.age * 30);
  }
  ctx.globalAlpha = 1;

  // Charge meter, with the sweet spot marked.
  const meter = { x: WIDTH - 40, y: HEIGHT - 150, width: 16, height: 110 };
  ctx.fillStyle = colors.background;
  ctx.fillRect(meter.x, meter.y, meter.width, meter.height);
  ctx.fillStyle = colors.accent;
  ctx.globalAlpha = 0.4;
  ctx.fillRect(
    meter.x,
    meter.y + meter.height * (1 - SWEET_SPOT.to),
    meter.width,
    meter.height * (SWEET_SPOT.to - SWEET_SPOT.from),
  );
  ctx.globalAlpha = 1;
  if (state.held !== null) {
    const charge = chargeLevel(state.held);
    ctx.fillStyle = inSweetSpot(charge) ? colors.accent : colors.muted;
    ctx.fillRect(
      meter.x,
      meter.y + meter.height * (1 - charge),
      meter.width,
      meter.height * charge,
    );
  }

  ctx.fillStyle = colors.text;
  ctx.font = canvasFont('body', 'bold');
  ctx.textAlign = 'left';
  ctx.fillText(`Score ${state.score}`, 16, HEIGHT - 20);
  ctx.textAlign = 'right';
  ctx.fillText(`Throws ${state.throwsLeft}/${THROWS}`, WIDTH - 60, HEIGHT - 20);

  if (state.phase === 'over') {
    ctx.fillStyle = colors.background;
    ctx.globalAlpha = 0.8;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.accent;
    ctx.font = canvasFont('title', 'bold');
    ctx.fillText(`Out of throws! You scored ${state.score}`, WIDTH / 2, HEIGHT / 2);
    ctx.fillStyle = colors.text;
    ctx.font = canvasFont('body');
    ctx.fillText('Click to play again', WIDTH / 2, HEIGHT / 2 + 40);
  }
}

export const horseLasso: CarnivalGame = {
  id: 'horse-lasso',
  name: 'Lasso the Horse (套马)',
  description:
    'Charge the lasso pole and catch galloping horses. Faster, farther horses score more.',

  start(canvas) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    let state = createState();
    let scoreRecorded = false;
    const aim = { x: WIDTH / 2, y: FIELD_TOP };

    const toCanvas = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: ((event.clientX - rect.left) / rect.width) * WIDTH,
        y: ((event.clientY - rect.top) / rect.height) * HEIGHT,
      };
    };
    const onMove = (event: PointerEvent) => Object.assign(aim, toCanvas(event));
    const onDown = (event: PointerEvent) => {
      Object.assign(aim, toCanvas(event));
      if (state.phase === 'over') {
        state = createState();
        scoreRecorded = false;
      } else {
        startCharge(state);
      }
    };
    // On the window, so letting go outside the canvas still throws.
    const onUp = () => {
      throwLasso(state, aim.x, aim.y);
    };
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);

    let frame = 0;
    let last = performance.now();
    const loop = (time: number) => {
      // Cap the step so a background tab doesn't teleport everything.
      const dt = Math.min((time - last) / 1000, 0.05);
      last = time;
      step(state, dt);
      if (state.phase === 'over' && !scoreRecorded) {
        recordScore(horseLasso.id, state.score);
        scoreRecorded = true;
      }
      draw(ctx, state, aim);
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  },
};

export default horseLasso;
