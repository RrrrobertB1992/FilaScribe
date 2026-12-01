import { describe, it, expect } from 'vitest';
import * as SC from '../src/lib/savedColors.js';

const K = 'Polymaker|PLA';

describe('saved colors', () => {
  it('saves newest first and merges variants for the same colors', () => {
    let all = SC.save({}, K, ['111111'], '1', 'Matte');
    all = SC.save(all, K, ['222222'], '1', '');
    all = SC.save(all, K, ['111111'], '1', 'Silk');
    const list = SC.entriesFor(all, K);
    expect(list.map((e) => e.colors[0])).toEqual(['111111', '222222']);
    expect(list[0].variants).toEqual(['Matte', 'Silk']);
  });

  it('keeps gradient and segments of the same colors apart', () => {
    let all = SC.save({}, K, ['111111', '222222'], '0', '');
    all = SC.save(all, K, ['111111', '222222'], '1', '');
    expect(SC.entriesFor(all, K)).toHaveLength(2);
    expect(SC.entryId(SC.entriesFor(all, K)[1])).toBe('111111,222222~gradient');
  });

  it('removes a variant, then the row when none are left', () => {
    let all = SC.save({}, K, ['111111'], '1', 'Matte');
    all = SC.save(all, K, ['111111'], '1', 'Silk');
    all = SC.removeVariant(all, K, '111111', 'Matte');
    expect(SC.entriesFor(all, K)[0].variants).toEqual(['Silk']);
    all = SC.removeVariant(all, K, '111111', 'Silk');
    expect(all[K]).toBeUndefined();
  });

  it('replaces colors in place, or merges into a matching row', () => {
    let all = SC.save({}, K, ['111111'], '1', 'A');
    all = SC.save(all, K, ['222222'], '1', 'B');
    all = SC.rename(all, K, '111111', ' Black ');
    let r = SC.replaceColors(all, K, '111111', ['333333'], '1');
    expect(r.id).toBe('333333');
    expect(SC.entriesFor(r.all, K)[1]).toMatchObject({ colors: ['333333'], name: 'Black' });
    r = SC.replaceColors(r.all, K, '333333', ['222222'], '1');
    const list = SC.entriesFor(r.all, K);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ name: 'Black', variants: ['B', 'A'] });
  });

  it('imports an exported list and skips bad data', () => {
    const exported = {
      'Generic|PETG': [{ colors: ['aabbcc', 'nothex'], name: 'Sky', variants: ['Basic'] }],
      'bad key': [{ colors: ['000000'] }],
      'Generic|PLA': 'nope',
    };
    const { all, added } = SC.importInto({}, exported);
    expect(added).toBe(1);
    expect(Object.keys(all)).toEqual(['Generic|PETG']);
    expect(all['Generic|PETG'][0].colors).toEqual(['AABBCC']);
    const again = SC.importInto(all, { 'Generic|PETG': [{ colors: ['AABBCC'], name: '', variants: ['Matte'] }] });
    expect(again.added).toBe(0);
    expect(again.all['Generic|PETG'][0].variants).toEqual(['Basic', 'Matte']);
  });

  it('pins a row so it is shown first, and a pin can be let go', () => {
    let all = SC.save({}, K, ['111111'], '1', '');
    all = SC.save(all, K, ['222222'], '1', '');
    all = SC.save(all, K, ['333333'], '1', '');
    // newest first: 333333, 222222, 111111
    all = SC.togglePin(all, K, '111111');
    expect(SC.ordered(SC.entriesFor(all, K)).map((e) => e.colors[0])).toEqual(['111111', '333333', '222222']);
    all = SC.togglePin(all, K, '222222');
    expect(SC.ordered(SC.entriesFor(all, K)).map((e) => e.colors[0])).toEqual(['222222', '111111', '333333']);
    all = SC.togglePin(all, K, '111111');
    expect(SC.entriesFor(all, K).find((e) => e.colors[0] === '111111').pinned).toBeUndefined();
    expect(SC.togglePin(all, K, 'nope')).toBe(all);
  });

  it('keeps a pin when the same colors are saved again, edited, merged or imported', () => {
    let all = SC.togglePin(SC.save({}, K, ['111111'], '1', 'Matte'), K, '111111');
    all = SC.save(all, K, ['111111'], '1', 'Silk');
    expect(SC.entriesFor(all, K)[0].pinned).toBe(true);
    all = SC.save(all, K, ['222222'], '1', '');
    // editing the pinned row into another row's colors keeps the pin on the merged row
    all = SC.replaceColors(all, K, '111111', ['222222'], '1').all;
    expect(SC.entriesFor(all, K)).toHaveLength(1);
    expect(SC.entriesFor(all, K)[0].pinned).toBe(true);
    // an import pins a row you already have, and brings new pinned rows pinned
    const plain = SC.save({}, K, ['333333'], '1', '');
    const merged = SC.importInto(plain, { [K]: [{ colors: ['333333'], name: '', variants: [''], pinned: true }, { colors: ['444444'], name: '', variants: [''], pinned: true }] });
    expect(SC.entriesFor(merged.all, K).map((e) => e.pinned)).toEqual([true, true]);
  });

  it('ignores a pin that is not exactly true when loading', () => {
    const data = { [K]: [{ colors: ['111111'], name: '', variants: [''], pinned: 'yes' }, { colors: ['222222'], name: '', variants: [''], pinned: true }] };
    const mem = { v: JSON.stringify(data), getItem() { return this.v; }, setItem(_, v) { this.v = v; } };
    expect(SC.load(mem)[K].map((e) => e.pinned)).toEqual([undefined, true]);
  });

  it('loads and stores through a storage object', () => {
    const mem = { v: null, getItem() { return this.v; }, setItem(_, v) { this.v = v; } };
    SC.store(SC.save({}, K, ['111111'], '1', ''), mem);
    expect(SC.load(mem)[K]).toHaveLength(1);
    mem.v = '{broken';
    expect(SC.load(mem)).toEqual({});
  });
});

describe('saved colors: renaming brands', () => {
  it('moves rows to the new spelling and merges with rows already there', () => {
    const all = {
      'eSun|PLA': [{ colors: ['111111'], name: 'Old', variants: [''] }, { colors: ['222222'], name: '', variants: [''] }],
      'eSUN 3D|PLA': [{ colors: ['111111'], name: 'Kept', variants: ['Matte'] }],
      'Generic|PLA': [{ colors: ['333333'], name: '', variants: [''] }],
    };
    const next = SC.renameBrands(all, (b) => (b.toLowerCase() === 'esun' ? 'eSUN 3D' : b));
    expect(Object.keys(next).sort()).toEqual(['Generic|PLA', 'eSUN 3D|PLA']);
    expect(next['eSUN 3D|PLA'].map((e) => e.colors[0])).toEqual(['111111', '222222']);
    expect(next['eSUN 3D|PLA'][0].name).toBe('Kept');
    expect(next['eSUN 3D|PLA'][0].variants).toEqual(['Matte', '']);
  });

  it('returns the same object when nothing changes', () => {
    const all = { 'Generic|PLA': [{ colors: ['333333'], name: '', variants: [''] }] };
    expect(SC.renameBrands(all, (b) => b)).toBe(all);
  });
});
