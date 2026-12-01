// Workshop engine hook registry: level defs name hooks by id; the id must resolve here at load (levelDef.ts parseLevelDef).
// Pure TS, no Phaser. The L20 hooks register themselves in a later task.
const modules = new Map<string, unknown>();

/** Registers a hook module under an id (kebab-case, as `hookId` in levelDef.ts). Re-registering an id is a bug. */
export function register(id: string, module: unknown): void {
  if (modules.has(id)) throw new Error(`Workshop hook "${id}" is already registered`);
  modules.set(id, module);
}

/** The hook module for an id, or undefined when none is registered. */
export function lookup(id: string): unknown {
  return modules.get(id);
}

/** Every registered hook id (a snapshot; pass it as `deps.hooks` to parseLevelDef). */
export function hookIds(): ReadonlySet<string> {
  return new Set(modules.keys());
}
