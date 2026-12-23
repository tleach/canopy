import test from 'node:test';
import assert from 'node:assert/strict';
import { isWord, evaluate, dailyKey, dailyAnswer, randomAnswer } from '../dist/bloom-engine.js';
import { guesses, answers } from '../dist/words.js';

test('five-letter guesses include common words and tolerate mixed case', () => {
  for (const word of ['Bloom','glass','SWIFT','AdIeU','crane','words','tulip','bacon','trees','yacht','rhyme','emoji']) {
    assert.ok(isWord(word),word);
  }
  for (const invalid of ['','four','longer','12345','A BCD','TR@IL','QZXJK','ABC\n','apple ',null,undefined]) {
    assert.equal(isWord(invalid),false);
  }
});

test('each letter can be used once, with exact matches taking precedence', () => {
  assert.deepEqual(evaluate('ALLEY','apple'), ['exact','present','absent','present','absent']);
  assert.deepEqual(evaluate('EERIE','THERE'), ['present','absent','present','absent','exact']);
  assert.deepEqual(evaluate('SHEEP','SLEEP'), ['exact','absent','exact','exact','exact']);
  assert.deepEqual(evaluate('poppy','PUPPY'), ['exact','absent','exact','exact','exact']);
  assert.deepEqual(evaluate('PAPER','apple'), ['present','present','exact','present','absent']);
  assert.deepEqual(evaluate('LEMON','MELON'), ['present','exact','present','exact','exact']);
  assert.deepEqual(evaluate('civic','CIVIC'), Array(5).fill('exact'));
  assert.deepEqual(evaluate('APPLE','FROST'), Array(5).fill('absent'));
});

test('the offline dictionary and answer pool are unique, playable, uppercase words', () => {
  assert.ok(guesses.length >= 11000);
  assert.ok(answers.length >= 1000);
  for (const list of [guesses,answers]) {
    assert.equal(new Set(list).size,list.length);
    assert.ok(list.every(word => /^[A-Z]{5}$/.test(word) && isWord(word)));
  }
});

test('local dates are padded and consecutive days exhaust one shuffled cycle, including leap day', () => {
  assert.equal(dailyKey(new Date(2028,0,9,23,59)), '2028-01-09');
  assert.equal(dailyKey(new Date(2028,0,10,0,0)), '2028-01-10');
  const first = Date.UTC(2028,1,28);
  const consecutive = Array.from({length:answers.length}, (_,i) => {
    const key = new Date(first + i * 86400000).toISOString().slice(0,10);
    const word = dailyAnswer(key);
    assert.equal(word,dailyAnswer(key));
    return word;
  });
  assert.deepEqual(new Set(consecutive),new Set(answers));
});

test('random games accept exclusions without retrying or repeating a previous answer', () => {
  const pool = new Set(answers);
  assert.ok(pool.has(randomAnswer()));
  for (const answer of answers) {
    const next = randomAnswer(answer.toLowerCase());
    assert.notEqual(next,answer);
    assert.ok(pool.has(next));
  }
});
