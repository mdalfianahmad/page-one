// The story shape strip's scale (US-057-AC1). One width per eighth of a page for every block, so
// blocks compare across lines and across scripts; a floor keeps the longest scene number whole.

/** Width of one eighth of a page, in CSS pixels. A page is 64px. */
export const PX_PER_EIGHTH = 8;

/** Width of one digit of a scene number at the strip's 12px semibold, rounded up, in CSS pixels. */
const DIGIT_PX = 7;
/** Room around the number, including the 3px inset edge between blocks, in CSS pixels. */
const NUMBER_PAD_PX = 9;

/** The narrowest a block may be, so that the highest scene number in the script fits inside it. */
export const minBlockWidth = (lastNumber: number): number => String(Math.max(1, lastNumber)).length * DIGIT_PX + NUMBER_PAD_PX;

/** A block's width in CSS pixels. */
export const blockWidth = (eighths: number, lastNumber: number): number => Math.max(minBlockWidth(lastNumber), eighths * PX_PER_EIGHTH);
