/**
 * Stars for a finished level:
 *   ★★★  moves ≤ par
 *   ★★   moves ≤ par + max(2, ceil(par / 2))
 *   ★    any solution
 * `par` is the optimum found by the solver, so three stars always need a
 * perfect solution – but two stars stay within reach for everyone.
 */
export function getStars(moves, par) {
  if (!par) return 3;
  if (moves <= par) return 3;
  if (moves <= par + Math.max(2, Math.ceil(par / 2))) return 2;
  return 1;
}

/** Text like ★★☆ for sharing results. */
export function formatStars(stars) {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}
