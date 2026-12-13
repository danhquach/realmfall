/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRealm } from '../core/realm.ts';
import { ALERT_WORD, invasionAlert } from './invasionAlert.ts';

const css = readFileSync(new URL('../page.css', import.meta.url), 'utf8');

const announced = () => {
  const realm = createRealm(1);
  const units = { ...realm.army, spearman: 10 };
  return { ...realm, time: 336, scouted: { slot: 6, units, from: null } };
};

describe('the invasion alert (§14, §22)', () => {
  it('is null with no invasion announced', () => {
    expect(invasionAlert(createRealm(1))).toBeNull();
  });

  it('with no soldiers and no Barracks says what is needed and opens Military', () => {
    const realm = announced();
    const alert = invasionAlert(realm)!;
    expect(alert.warning).toMatch(/^Bandits arrive in \d+ s: about /);
    expect(alert.need).toBe('No army: order a Barracks under Military');
    expect(alert.opensMilitary).toBe(true);
  });

  it('with a Barracks but no soldiers says to train, with no control', () => {
    const realm = announced();
    const alert = invasionAlert({ ...realm, buildings: { ...realm.buildings, barracks: 1 } })!;
    expect(alert.need).toBe('No army: train soldiers below');
    expect(alert.opensMilitary).toBe(false);
  });

  it('with soldiers standing only warns', () => {
    const realm = announced();
    const alert = invasionAlert({ ...realm, army: { ...realm.army, spearman: 2 } })!;
    expect(alert.need).toBeNull();
    expect(alert.opensMilitary).toBe(false);
  });

  it('is marked by a word and a border, not by colour alone', () => {
    expect(ALERT_WORD).toBe('Invasion');
    expect(/\.warn-line \{[^}]*border: 2px solid transparent;/.test(css)).toBe(true);
    expect(/\.warn-line\.active \{[^}]*border-color: var\(--negative\);/.test(css)).toBe(true);
  });
});
