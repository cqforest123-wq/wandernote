// Legacy purchase flags. The local-only release does not import purchase flows.

export const ENABLE_PURCHASES = false;

// Records have no account or plan-based count limit.
export const BETA_UNLOCK_PRO = false;

// Map Photo trial: local vector linework, no tiles, no account, no network.
// True on the trial branch only; the Profile entry hides entirely when false.
export const ENABLE_MAP_PHOTO_TRIAL = true;
