export type PageScrollLockOptions = {
  /** Also lock `document.documentElement.style.overflow = "hidden"`. */
  lockRoot?: boolean;
  /** Also set `overscrollBehavior = "none"` on `html` and `body`. */
  lockOverscroll?: boolean;
};

type LockEntry = {
  lockRoot: boolean;
  lockOverscroll: boolean;
};

type SavedStyles = {
  bodyOverflow: string;
  rootOverflow: string;
  bodyOverscroll: string;
  rootOverscroll: string;
};

const activeLocks = new Set<LockEntry>();
let savedStyles: SavedStyles | null = null;

function applyScrollLockStyles() {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const body = document.body;
  if (!root || !body) return;

  if (activeLocks.size === 0) {
    if (savedStyles) {
      root.style.overflow = savedStyles.rootOverflow;
      root.style.overscrollBehavior = savedStyles.rootOverscroll;
      body.style.overflow = savedStyles.bodyOverflow;
      body.style.overscrollBehavior = savedStyles.bodyOverscroll;
      savedStyles = null;
    }
    return;
  }

  let needsRoot = false;
  let needsOverscroll = false;
  for (const entry of activeLocks) {
    if (entry.lockRoot) needsRoot = true;
    if (entry.lockOverscroll) needsOverscroll = true;
  }

  body.style.overflow = "hidden";
  root.style.overflow = needsRoot ? "hidden" : (savedStyles?.rootOverflow ?? "");
  body.style.overscrollBehavior = needsOverscroll ? "none" : (savedStyles?.bodyOverscroll ?? "");
  root.style.overscrollBehavior = needsOverscroll ? "none" : (savedStyles?.rootOverscroll ?? "");
}

/**
 * Reference-counted page scroll lock.
 * Safe when multiple overlays (e.g. CartDrawer + ProductModal) overlap in mount/unmount order:
 * original styles are captured only on the first active lock and restored only when all locks release.
 */
export function lockPageScroll(options: PageScrollLockOptions = {}): () => void {
  if (typeof document === "undefined" || !document.body || !document.documentElement) {
    return () => {};
  }

  if (activeLocks.size === 0) {
    savedStyles = {
      bodyOverflow: document.body.style.overflow,
      rootOverflow: document.documentElement.style.overflow,
      bodyOverscroll: document.body.style.overscrollBehavior,
      rootOverscroll: document.documentElement.style.overscrollBehavior,
    };
  }

  const entry: LockEntry = {
    lockRoot: Boolean(options.lockRoot),
    lockOverscroll: Boolean(options.lockOverscroll),
  };
  activeLocks.add(entry);
  applyScrollLockStyles();

  let released = false;
  return () => {
    if (released) return;
    released = true;
    if (!activeLocks.delete(entry)) return;
    applyScrollLockStyles();
  };
}

export function resetScrollLocksForTest() {
  activeLocks.clear();
  if (typeof document !== "undefined" && document.body && document.documentElement && savedStyles) {
    document.documentElement.style.overflow = savedStyles.rootOverflow;
    document.documentElement.style.overscrollBehavior = savedStyles.rootOverscroll;
    document.body.style.overflow = savedStyles.bodyOverflow;
    document.body.style.overscrollBehavior = savedStyles.bodyOverscroll;
  }
  savedStyles = null;
}
