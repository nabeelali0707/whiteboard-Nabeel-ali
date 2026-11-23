// When each drawn element should start, as a character position in the scene's narration.
// An element with a `cue` starts when the voice reaches that phrase; one without a cue gets an even
// share of the narration in draw order. Positions never go backwards, because elements draw in order.
export function cueStarts(say: string, draw: Array<{ cue?: unknown } | null | undefined>): number[] {
  const text = say.toLowerCase();
  const n = draw.length;
  const out: number[] = [];
  let prev = 0;
  draw.forEach((el, i) => {
    let at = Math.round((i / Math.max(1, n)) * text.length);
    const cue = typeof el?.cue === 'string' ? el.cue.trim().toLowerCase() : '';
    if (cue) {
      let hit = text.indexOf(cue, prev);
      if (hit < 0) hit = text.indexOf(cue);
      if (hit >= 0) at = hit;
    }
    prev = Math.max(prev, at);
    out.push(prev);
  });
  return out;
}
