import { describe, expect, it } from 'vitest';
import { stillThereWords } from './still-there-words';

describe('the words of the sleep warning', () => {
  it('asks Still there? for an idle machine, with the seconds left and a Stay button', () => {
    expect(stillThereWords(57, 'idle')).toEqual({ title: 'Still there?', text: 'Your project goes to sleep in 57 seconds.', canStay: true });
  });

  it('says the team limit is the reason, in minutes, with no Stay button', () => {
    expect(stillThereWords(420, 'cap')).toEqual({ title: 'Team limit reached.', text: 'This project goes to sleep in 7 minutes. Feega saves your work first.', canStay: false });
  });

  it('counts the last two minutes in seconds', () => {
    expect(stillThereWords(90, 'cap').text).toBe('This project goes to sleep in 90 seconds. Feega saves your work first.');
  });
});
