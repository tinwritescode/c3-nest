import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';

import { describe, expect, test } from 'vitest';

import { validateEnv } from './env.server';
import { publicEnvSchema, serverEnvSchema } from './schema';

const example = parseEnv(readFileSync(resolve(import.meta.dirname, '../../.env.example'), 'utf8'));

function messageOf(act: () => void): string {
  try {
    act();
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error('nothing was thrown');
}

describe('.env.example', () => {
  test('passes the schema', () => {
    expect(() => {
      validateEnv(example);
    }).not.toThrow();
  });

  test('lists exactly the variables of the schema', () => {
    const variables = [publicEnvSchema, serverEnvSchema].flatMap(({ shape }) => Object.keys(shape));
    expect(Object.keys(example).toSorted()).toEqual(variables.toSorted());
  });
});

describe('validateEnv', () => {
  test('names every problem at once and keeps the values out of the message', () => {
    const message = messageOf(() => {
      validateEnv({ ...example, PUBLIC_API_URL: undefined, JWT_SECRET: 'too-short-a-secret' });
    });
    expect(message).toContain('PUBLIC_API_URL');
    expect(message).toContain('JWT_SECRET');
    expect(message).not.toContain('too-short-a-secret');
  });

  test('refuses to guess how to sign in', () => {
    expect(() => {
      validateEnv({ ...example, AUTH_MODE: undefined });
    }).toThrow(/AUTH_MODE/);
  });
});
