/** Snapshot-based undo and redo. States are stored as JSON strings so they cannot be mutated later. */
export class History {
  constructor(limit = 200) {
    this.limit = limit;
    this.past = [];
    this.future = [];
  }

  /** Record the state as it was before a change. */
  push(state) {
    this.past.push(JSON.stringify(state));
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
  }

  get canUndo() {
    return this.past.length > 0;
  }

  get canRedo() {
    return this.future.length > 0;
  }

  /** Return the previous state, given the current one, or null. */
  undo(current) {
    if (!this.canUndo) return null;
    this.future.push(JSON.stringify(current));
    return JSON.parse(this.past.pop());
  }

  /** Return the next state, given the current one, or null. */
  redo(current) {
    if (!this.canRedo) return null;
    this.past.push(JSON.stringify(current));
    return JSON.parse(this.future.pop());
  }

  clear() {
    this.past = [];
    this.future = [];
  }
}
