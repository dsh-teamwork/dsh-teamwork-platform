import { describe, expect, it } from 'vitest';

import { installedVersion, installsOf, isBehind, isOutdated, isRecommended, type AssetInstall } from '../asset-installs';

const item = { id: 'm', version: 4 };
const latest: AssetInstall = { configId: 'm', hostId: 'h1', mode: 'latest' };
const pinned: AssetInstall = { configId: 'm', hostId: 'h2', mode: 'pinned', version: 2 };

describe('installs', () => {
  it('reads the computers that have an item and the version each runs', () => {
    expect(installsOf(item, [latest, pinned, { ...latest, configId: 'other' }])).toEqual([latest, pinned]);
    expect(installedVersion(item, latest)).toBe(4);
    expect(installedVersion(item, pinned)).toBe(2);
  });
  it('says a pinned install can update only while the item is still offered', () => {
    expect(isOutdated(item, pinned)).toBe(true);
    expect(isOutdated(item, latest)).toBe(false);
    expect(isOutdated({ ...item, version: 2 }, pinned)).toBe(false);
    expect(isOutdated({ ...item, assetArchived: true }, pinned)).toBe(false);
  });
});

describe('the team’s recommendation', () => {
  it('is a version an admin named, never on a withdrawn item', () => {
    expect(isRecommended(item)).toBe(false);
    expect(isRecommended({ ...item, recommendedVersion: 0 })).toBe(false);
    expect(isRecommended({ ...item, recommendedVersion: 2 })).toBe(true);
    expect(isRecommended({ ...item, recommendedVersion: 2, assetArchived: true })).toBe(false);
  });
  it('is behind while a newer version is published', () => {
    expect(isBehind({ ...item, recommendedVersion: 2 })).toBe(true);
    expect(isBehind({ ...item, recommendedVersion: 4 })).toBe(false);
    expect(isBehind({ ...item, recommendedVersion: 2, assetArchived: true })).toBe(false);
  });
});
