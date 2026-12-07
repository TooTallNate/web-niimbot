import { atkinson, bayer, floydsteinberg, threshold } from './monochrome';
import type { Bit } from './printer';

export type DitherAlgorithm = 'atkinson' | 'floydsteinberg' | 'bayer' | 'threshold';

export const DITHER_ALGORITHMS: { value: DitherAlgorithm; label: string; usesThreshold: boolean }[] = [
	{ value: 'atkinson', label: 'Atkinson', usesThreshold: false },
	{ value: 'floydsteinberg', label: 'Floyd–Steinberg', usesThreshold: false },
	{ value: 'bayer', label: 'Bayer (ordered)', usesThreshold: true },
	{ value: 'threshold', label: 'Threshold (no dithering)', usesThreshold: true },
];

export function getDitherFn(
	algorithm: DitherAlgorithm,
	thresholdValue: number
): (image: ImageData) => void {
	switch (algorithm) {
		case 'floydsteinberg':
			return floydsteinberg;
		case 'bayer':
			return (image) => bayer(image, thresholdValue);
		case 'threshold':
			return (image) => threshold(image, thresholdValue);
		default:
			return atkinson;
	}
}

export function ditheredImageData(
	canvas: HTMLCanvasElement,
	dither: (image: ImageData) => void
): ImageData | null {
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
	const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
	dither(image);
	return image;
}

/**
 * Converts the dithered label into rows of bits for the printer. The print
 * head runs along the label's height, so the image is rotated 90° clockwise.
 */
export function imageToPrintLines(image: ImageData): Bit[][] {
	const { width, height, data } = image;
	const lines: Bit[][] = new Array(width);
	for (let x = 0; x < width; x++) {
		const line: Bit[] = new Array(height);
		for (let r = 0; r < height; r++) {
			// Rotated clockwise: output row x, column r maps to source (x, height - 1 - r)
			const i = ((height - 1 - r) * width + x) * 4;
			const lum = (data[i] + data[i + 1] + data[i + 2]) / 3;
			line[r] = lum > 128 ? 0 : 1;
		}
		lines[x] = line;
	}
	return lines;
}

/**
 * Moves the print along the label by `offset` rows (positive is further from
 * the start of the label), keeping the same length. A longer print would
 * overrun into the next label.
 */
export function shiftPrintLines(lines: Bit[][], offset: number): Bit[][] {
	const n = Math.round(offset);
	if (n === 0 || lines.length === 0) return lines;
	const blank = (): Bit[] => new Array(lines[0].length).fill(0);
	if (n > 0) {
		const pad = Array.from({ length: Math.min(n, lines.length) }, blank);
		return [...pad, ...lines].slice(0, lines.length);
	}
	const pad = Array.from({ length: Math.min(-n, lines.length) }, blank);
	return [...lines.slice(-n), ...pad];
}

