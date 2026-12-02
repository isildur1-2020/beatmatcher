import { describe, expect, it } from 'vitest';
import { matchup } from '../../../test/fixtures.ts';
import { applyOrder, moveIdBy, moveItem, reorderIds, sortByPosition } from './matchupOrder.ts';

describe('matchup ordering helpers', () => {
  it('moves items inside bounds only', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveItem(['a', 'b'], 1, 1)).toBeNull();
    expect(moveItem(['a', 'b'], 0, 2)).toBeNull();
    expect(moveItem(['a', 'b'], -1, 0)).toBeNull();
  });

  it('moves an id up or down (arrow buttons)', () => {
    const ids = ['a', 'b', 'c'];
    expect(moveIdBy(ids, 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveIdBy(ids, 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveIdBy(ids, 'a', -1)).toBeNull();
    expect(moveIdBy(ids, 'c', 1)).toBeNull();
    expect(moveIdBy(ids, 'x', 1)).toBeNull();
    expect(ids).toEqual(['a', 'b', 'c']);
  });

  it('computes the order after a drag and drop', () => {
    const ids = ['a', 'b', 'c', 'd'];
    expect(reorderIds(ids, 'a', 'c')).toEqual(['b', 'c', 'a', 'd']);
    expect(reorderIds(ids, 'd', 'b')).toEqual(['a', 'd', 'b', 'c']);
    expect(reorderIds(ids, 'a', 'a')).toBeNull();
    expect(reorderIds(ids, 'a', null)).toBeNull();
    expect(reorderIds(ids, 'a', 'zz')).toBeNull();
  });

  it('applies an order and renumbers positions', () => {
    const [m1, m2, m3] = [0, 1, 2].map((position) => matchup({ position }));
    const ordered = applyOrder([m1!, m2!, m3!], [m3!.id, m1!.id]);
    expect(ordered.map((m) => m.id)).toEqual([m3!.id, m1!.id, m2!.id]);
    expect(ordered.map((m) => m.position)).toEqual([0, 1, 2]);
    // untouched objects are reused
    expect(applyOrder([m1!, m2!], [m1!.id, m2!.id])[0]).toBe(m1);
  });

  it('sorts by position without mutating', () => {
    const list = [matchup({ position: 3 }), matchup({ position: 1 })];
    expect(sortByPosition(list).map((m) => m.position)).toEqual([1, 3]);
    expect(list[0]?.position).toBe(3);
  });
});
