import { guesses, answers } from './words.js';

const dictionary = new Set(guesses);

export function isWord(str) {
  return typeof str === 'string' && /^[a-zA-Z]{5}$/.test(str) && dictionary.has(str.toUpperCase());
}

export function evaluate(guess, answer) {
  const tried = guess.toUpperCase(), target = answer.toUpperCase();
  const result = Array(5).fill('absent');
  const remaining = new Map();
  // Reserve exact matches before assigning any misplaced duplicates.
  for (let i = 0; i < 5; i++) {
    if (tried[i] === target[i]) result[i] = 'exact';
    else remaining.set(target[i], (remaining.get(target[i]) || 0) + 1);
  }
  for (let i = 0; i < 5; i++) {
    const n = remaining.get(tried[i]);
    if (result[i] === 'exact' || !n) continue;
    result[i] = 'present';
    remaining.set(tried[i], n - 1);
  }
  return result;
}

export function dailyKey(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
}

export function dailyAnswer(key = dailyKey()) {
  // Interpret a local calendar label at UTC midnight so daylight saving
  // cannot skip or repeat a slot. Answers are shuffled once in words.js.
  const day = Date.parse(key + 'T00:00:00Z') / 86400000;
  return answers[((day % answers.length) + answers.length) % answers.length];
}

export function randomAnswer(exclude = '') {
  const skipped = answers.indexOf(exclude.toUpperCase());
  const size = answers.length - Number(skipped !== -1);
  const index = Math.floor(Math.random() * size);
  return answers[skipped !== -1 && index >= skipped ? index + 1 : index];
}
