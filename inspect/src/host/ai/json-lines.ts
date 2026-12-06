import { Transform } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';

const BOM = '﻿';
const MESSAGE_START = '{';

export const jsonLines = (onOther: (line: string) => void): Transform => {
  const decoder = new StringDecoder('utf8');
  let pending = '';

  const lineOf = (raw: string): string => raw.replace(BOM, '').trim();

  const route = (raw: string, push: (line: string) => void) => {
    const line = lineOf(raw);
    if (line === '') {
      return;
    }
    if (line.startsWith(MESSAGE_START)) {
      push(`${line}\n`);
      return;
    }
    onOther(line);
  };

  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      const lines = (pending + decoder.write(chunk)).split('\n');
      pending = lines.pop() ?? '';
      lines.forEach((line) => route(line, (out) => this.push(out)));
      done();
    },
    flush(done) {
      route(pending + decoder.end(), (out) => this.push(out));
      done();
    }
  });
};
