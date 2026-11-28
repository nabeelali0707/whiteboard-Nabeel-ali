// Boards drawn recently, so continue_lesson can add to one. Memory only: nothing is written to disk,
// entries expire, and a restart forgets them all. The random id is the only way to reach a board.
import { randomUUID } from 'node:crypto';

export type StoredBoard = { title: string; lang: string; scenes: Array<Record<string, unknown>> };

export class BoardStore {
  private boards = new Map<string, { board: StoredBoard; expires: number }>();

  private max: number;
  private ttlMs: number;
  private now: () => number;

  constructor(max = 500, ttlMs = 6 * 60 * 60 * 1000, now: () => number = Date.now) {
    this.max = max;
    this.ttlMs = ttlMs;
    this.now = now;
  }

  save(board: StoredBoard, id: string = randomUUID()): string {
    this.boards.delete(id);
    this.boards.set(id, { board, expires: this.now() + this.ttlMs });
    // a Map keeps insertion order, so the first key is the least recently saved
    while (this.boards.size > this.max) this.boards.delete(this.boards.keys().next().value!);
    return id;
  }

  get(id: string): StoredBoard | undefined {
    const hit = this.boards.get(id);
    if (!hit) return undefined;
    if (hit.expires <= this.now()) {
      this.boards.delete(id);
      return undefined;
    }
    return hit.board;
  }
}
