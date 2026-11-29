// Free placement: one drag belongs to one pointer. Pure TS, no Phaser. Spec: docs/specs/workshop-free-placement.md (AC-05).

export interface PointerGuard {
  /** Begins a drag for `id`; false when another pointer already holds one. */
  start(id: number): boolean;
  /** Does `id` hold the drag? */
  owns(id: number): boolean;
  /** `id` lifted: true (and the drag is over) only when it was the owner; any other pointer is ignored. */
  end(id: number): boolean;
  /** The drag is over whoever held it (the pointer left the canvas, a cancel): true when there was one. */
  endAny(): boolean;
}

export function createPointerGuard(): PointerGuard {
  let owner: number | null = null;
  return {
    start(id) {
      if (owner !== null) return false;
      owner = id;
      return true;
    },
    owns: (id) => owner === id,
    end(id) {
      if (owner !== id) return false;
      owner = null;
      return true;
    },
    endAny() {
      const had = owner !== null;
      owner = null;
      return had;
    },
  };
}
