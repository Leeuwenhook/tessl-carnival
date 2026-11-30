import { describe, expect, it } from 'vitest';
import {
  CHARGE_TIME,
  FIELD_TOP,
  FLIGHT_TIME,
  THROWS,
  chargeLevel,
  createState,
  scoreForCatch,
  startCharge,
  step,
  throwLasso,
  type Horse,
} from './game';

const horse: Horse = { x: 400, y: 280, size: 20, speed: 0, points: 25 };

/** Holds the button for `held` seconds and throws at the aim point. */
function throwAt(state: ReturnType<typeof createState>, x: number, y: number, held: number) {
  startCharge(state);
  step(state, held);
  return throwLasso(state, x, y);
}

describe('lasso the horse', () => {
  it('starts with every throw left, no score and horses in the field', () => {
    const state = createState();
    expect(state.throwsLeft).toBe(THROWS);
    expect(state.score).toBe(0);
    expect(state.phase).toBe('playing');
    expect(state.loop).toBeNull();
    expect(state.horses.length).toBeGreaterThan(0);
  });

  it('catches a horse when the loop lands on it', () => {
    const state = createState();
    state.horses = [{ ...horse }];
    expect(throwAt(state, horse.x, horse.y, CHARGE_TIME / 2)).toBe(true);
    expect(state.throwsLeft).toBe(THROWS - 1);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(horse.points);
    expect(state.loop).toBeNull();
    // The caught horse goes back to the start of its lane.
    expect(state.horses[0].x).not.toBe(horse.x);
  });

  it('scores nothing for a loop that misses', () => {
    const state = createState();
    state.horses = [{ ...horse }];
    throwAt(state, horse.x + 200, horse.y, CHARGE_TIME);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(0);
    expect(state.landings[0].points).toBe(0);
    expect(state.throwsLeft).toBe(THROWS - 1);
  });

  it('only checks for a catch once the loop lands', () => {
    const state = createState();
    state.horses = [{ ...horse }];
    throwAt(state, horse.x, horse.y, CHARGE_TIME / 2);
    step(state, FLIGHT_TIME / 2);
    expect(state.score).toBe(0);
    expect(state.loop).not.toBeNull();
  });

  it('gives a 1.5x bonus, rounded up, for a catch in the sweet spot of the charge', () => {
    expect(scoreForCatch(horse, 0.9)).toBe(38);
    expect(scoreForCatch(horse, 0.5)).toBe(25);

    const state = createState();
    state.horses = [{ ...horse }];
    throwAt(state, horse.x, horse.y, CHARGE_TIME * 0.9);
    step(state, FLIGHT_TIME);
    expect(state.score).toBe(38);
    expect(state.landings[0].bonus).toBe(true);
  });

  it('fills the charge and then empties it again while the button is held', () => {
    expect(chargeLevel(0)).toBe(0);
    expect(chargeLevel(CHARGE_TIME / 2)).toBeCloseTo(0.5);
    expect(chargeLevel(CHARGE_TIME)).toBe(1);
    expect(chargeLevel(CHARGE_TIME * 1.5)).toBeCloseTo(0.5);
    expect(chargeLevel(CHARGE_TIME * 2)).toBeCloseTo(0);
  });

  it('scores the lanes by the table in the README', () => {
    const lanes = [...new Map(createState().horses.map((h) => [h.y, h])).values()].sort(
      (a, b) => a.y - b.y,
    );
    expect(lanes.map((h) => [Math.abs(h.speed), h.points])).toEqual([
      [190, 35],
      [130, 25],
      [80, 15],
    ]);
    expect(lanes.map((h) => scoreForCatch(h, 1))).toEqual([53, 38, 23]);
    expect(lanes[0].y).toBeGreaterThanOrEqual(FIELD_TOP);
  });

  it('throws one loop at a time', () => {
    const state = createState();
    throwAt(state, 400, 200, 0.2);
    expect(startCharge(state)).toBe(false);
    expect(throwLasso(state, 400, 200)).toBe(false);
    expect(state.throwsLeft).toBe(THROWS - 1);
  });

  it('does not throw without charging first', () => {
    const state = createState();
    expect(throwLasso(state, 400, 200)).toBe(false);
    expect(state.throwsLeft).toBe(THROWS);
  });

  it('ends the round when the last throw has landed', () => {
    const state = createState();
    state.throwsLeft = 1;
    throwAt(state, 400, 200, 0.2);
    expect(state.throwsLeft).toBe(0);
    step(state, FLIGHT_TIME / 2);
    expect(state.phase).toBe('playing');
    step(state, FLIGHT_TIME);
    expect(state.phase).toBe('over');
    expect(startCharge(state)).toBe(false);
  });
});
