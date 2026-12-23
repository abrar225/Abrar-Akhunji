const prefix = 'abrar.games.';

export function readSave(game, blank) {
  try {
    return { ...blank, ...JSON.parse(localStorage.getItem(prefix + game)) };
  } catch {
    return { ...blank };
  }
}

export function writeSave(game, value) {
  try {
    localStorage.setItem(prefix + game, JSON.stringify(value));
  } catch { /* Progress lasts for this visit when storage is off. */ }
}
