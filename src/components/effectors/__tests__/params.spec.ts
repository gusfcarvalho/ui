import { describe, expect, it } from 'vitest';
import {
  checkParams,
  countSet,
  defaultFor,
  getPath,
  isLocked,
  paramLeaves,
  paramSections,
  pruneParams,
  setPath,
  unsetPath,
} from '../params';
import { notifyChannel, notifyOwner, slackParamsSchema } from './fixtures';

describe('params helpers', () => {
  it('sets and unsets dotted paths without mutating', () => {
    const base = { style: 'bad' };
    const next = setPath(base, 'on.repeated.text', 'x');
    expect(base).toEqual({ style: 'bad' });
    expect(next).toEqual({ style: 'bad', on: { repeated: { text: 'x' } } });
    expect(getPath(next, 'on.repeated.text')).toBe('x');
    expect(getPath(next, 'on.cleared.text')).toBeUndefined();
    const two = setPath(next, 'on.repeated.reply', false);
    expect(unsetPath(two, 'on.repeated.text')).toEqual({
      style: 'bad',
      on: { repeated: { reply: false } },
    });
    expect(unsetPath(next, 'on.repeated.text')).toEqual({ style: 'bad' });
    expect(unsetPath(next, 'missing.path')).toBe(next);
  });

  it('lists set values as leaves and counts them', () => {
    const p = {
      mentions: ['here'],
      on: { repeated: { text: 'x' } },
      empty: {},
    };
    expect(paramLeaves(p)).toEqual([
      { path: 'mentions', value: ['here'] },
      { path: 'on.repeated.text', value: 'x' },
    ]);
    expect(countSet(p)).toBe(2);
    expect(countSet(undefined)).toBe(0);
  });

  it('treats a locked parent or "*" as locking its children', () => {
    expect(isLocked(['layout'], 'layout')).toBe(true);
    expect(isLocked(['on'], 'on.repeated.text')).toBe(true);
    expect(isLocked(['on.rep'], 'on.repeated.text')).toBe(false);
    expect(isLocked(['*'], 'style')).toBe(true);
    expect(isLocked([], 'style')).toBe(false);
    expect(isLocked(null, 'style')).toBe(false);
  });

  it("takes the operator's default, else the schema's", () => {
    expect(defaultFor(notifyChannel.params, 'layout')).toBe('short');
    expect(defaultFor(notifyOwner.params, 'layout')).toBe('detailed');
    expect(defaultFor({ schema: slackParamsSchema }, 'on.repeated.text')).toBe(
      'Reminder {{.RepeatCount}}',
    );
  });

  it('checks values and drops what another action cannot take', () => {
    const params = {
      layout: 'detailed',
      style: 'purple',
      bogus: 1,
      on: { repeated: { text: 'x' } },
    };
    expect(checkParams(notifyChannel.params, params)).toEqual({
      layout: 'Locked by the operator.',
      style: 'Must be one of neutral, good, bad, warning.',
      bogus: 'Unknown parameter.',
    });
    expect(pruneParams(notifyChannel.params, params)).toEqual({
      style: 'purple',
      on: { repeated: { text: 'x' } },
    });
    expect(pruneParams(undefined, params)).toEqual({});
  });

  it('lays out sections: root fields, then objects, transitions in order', () => {
    const sections = paramSections(slackParamsSchema);
    expect(sections.map((s) => [s.path, s.depth, s.transition])).toEqual([
      ['', 0, undefined],
      ['on', 1, undefined],
      ['on.activated', 2, 'activated'],
      ['on.repeated', 2, 'repeated'],
      ['on.cleared', 2, 'cleared'],
    ]);
    expect(sections[0].fields.map((f) => f.path)).toEqual([
      'layout',
      'style',
      'title',
      'footer',
      'show_labels',
      'max_lines',
      'mentions',
    ]);
    expect(sections[3].title).toBe('On each repeat');
  });
});
