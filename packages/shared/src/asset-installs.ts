/**
 * How a team's preset or plugin reaches a member's DSH (the server's docs/adr/0098-installs-are-per-computer.md): only
 * the computers where the member installed it have it, each following its latest version or pinned to one. An admin's
 * recommendation is a label naming a version; it installs nothing. The web console and the closed phone app read an
 * item the same way from `GET …/configs` and `GET …/catalogue`.
 */

/** What these rules read of a preset or plugin (`Config`). */
export interface AssetItem {
  id: string;
  version: number;
  /** Withdrawn by its author or an admin: it stays where it is installed and installs nowhere new. */
  assetArchived?: boolean;
  /** The version the team's admin recommends; absent or 0 for none. */
  recommendedVersion?: number;
}

/** One of the reader's installs (`Install` in `GET …/catalogue`). */
export interface AssetInstall {
  configId: string;
  hostId: string;
  mode: 'latest' | 'pinned';
  /** The pinned version; absent while it follows the latest. */
  version?: number;
}

/** The reader's installs of the item, one per computer that has it. */
export const installsOf = <T extends AssetInstall>(item: AssetItem, installs: readonly T[]): T[] => installs.filter((install) => install.configId === item.id);

/** The version an install runs: the item's latest, or the one it is pinned to. */
export const installedVersion = (item: AssetItem, install: AssetInstall) => (install.mode === 'pinned' && install.version ? install.version : item.version);

/** Pinned below the latest version of an item still offered, so following the latest would update it. */
export const isOutdated = (item: AssetItem, install: AssetInstall) => installedVersion(item, install) < item.version && !item.assetArchived;

/** Marked by an admin as worth installing, and still offered. */
export const isRecommended = (item: AssetItem) => !item.assetArchived && (item.recommendedVersion ?? 0) > 0;

/** A recommendation an admin has not moved to the version published since. */
export const isBehind = (item: AssetItem) => isRecommended(item) && (item.recommendedVersion ?? 0) < item.version;
