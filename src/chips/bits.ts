import type { BitsAs } from '../engine/types';
import { disassemble } from './twig';

export const bitsOf = (value: number, width: number): string => value.toString(2).padStart(width, '0');
/** The number some bits stand for when the leftmost counts as negative. */
export const asSigned = (value: number, width: number): number => (value >= 2 ** (width - 1) ? value - 2 ** width : value);

/** The bits read in one of the ways the course teaches. */
export function readBits(value: number, width: number, as: BitsAs): string {
  switch (as) {
    case 'plain': return String(value);
    case 'signed': return String(asSigned(value, width));
    case 'hex': return `0x${value.toString(16).toUpperCase().padStart(Math.ceil(width / 4), '0')}`;
    case 'letter': return value > 32 && value !== 127 ? String.fromCodePoint(value) : value === 32 ? 'a space' : 'none';
    case 'twig': return disassemble(value);
  }
}
export const AS_NAME: Record<BitsAs, string> = { plain: 'as a number from 0', signed: 'with a sign', hex: 'in hexadecimal', letter: 'as a character', twig: 'as an instruction' };
