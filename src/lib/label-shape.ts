import type { LabelSize } from '@/templates/types';

export interface LabelCell {
	/** Center of the circle, in canvas pixels */
	cx: number;
	cy: number;
	r: number;
}

/**
 * The die-cut circles of a label, or `null` for plain rectangular labels.
 * Circles are centered on the printable band, so they may extend past the
 * top and bottom of the canvas when the label is wider than the print head.
 */
export function labelCells(size: LabelSize): LabelCell[] | null {
	const shape = size.shape;
	if (shape?.kind !== 'circles' || shape.count < 1) return null;
	const pitch = shape.pitch ?? size.width / shape.count;
	return Array.from({ length: shape.count }, (_, i) => ({
		cx: pitch * (i + 0.5),
		cy: size.height / 2,
		r: shape.diameter / 2,
	}));
}

/**
 * Size of the physical label for previews, which may extend beyond the
 * printable area (past the print head, and past the end of a shortened print).
 */
export function previewDimensions(size: LabelSize) {
	const cells = labelCells(size);
	if (!cells) return { width: size.width, height: size.height, offsetY: 0 };
	const width = Math.ceil(Math.max(size.width, ...cells.map((c) => c.cx + c.r)));
	const height = Math.ceil(Math.max(size.height, ...cells.map((c) => c.r * 2)));
	return { width, height, offsetY: (height - size.height) / 2 };
}

function addCirclesToPath(ctx: CanvasRenderingContext2D, cells: LabelCell[], offsetY = 0) {
	for (const c of cells) {
		ctx.moveTo(c.cx + c.r, c.cy + offsetY);
		ctx.arc(c.cx, c.cy + offsetY, c.r, 0, Math.PI * 2);
	}
}

/**
 * Paints everything outside of the label's die-cut shape white, so that
 * nothing is printed onto the backing.
 */
export function maskToShape(canvas: HTMLCanvasElement, size: LabelSize) {
	const cells = labelCells(size);
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!cells || !ctx) return;
	ctx.save();
	ctx.beginPath();
	ctx.rect(0, 0, canvas.width, canvas.height);
	addCirclesToPath(ctx, cells);
	ctx.fillStyle = 'white';
	ctx.fill('evenodd');
	ctx.restore();
}

/**
 * Draws the label image as it will look on the physical label: the die-cut
 * shape, with the parts the print head can't reach shaded.
 */
export function drawShapedPreview(
	target: HTMLCanvasElement,
	image: CanvasImageSource,
	size: LabelSize,
	highlightColumn?: number
) {
	const cells = labelCells(size);
	const ctx = target.getContext('2d');
	if (!cells || !ctx) return;
	const { width, height, offsetY } = previewDimensions(size);
	target.width = width;
	target.height = height;

	ctx.clearRect(0, 0, target.width, target.height);
	ctx.save();
	ctx.beginPath();
	addCirclesToPath(ctx, cells, offsetY);
	ctx.clip();
	ctx.fillStyle = 'white';
	ctx.fillRect(0, 0, target.width, target.height);
	ctx.drawImage(image, 0, offsetY);
	// Unprintable areas: outside of the print head's reach, and past the end
	// of the print
	ctx.fillStyle = 'rgba(115, 115, 115, 0.3)';
	ctx.fillRect(0, 0, target.width, offsetY);
	ctx.fillRect(0, offsetY + size.height, target.width, offsetY);
	ctx.fillRect(size.width, offsetY, target.width - size.width, size.height);
	if (typeof highlightColumn === 'number') {
		ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
		ctx.fillRect(highlightColumn, 0, target.width - highlightColumn, target.height);
		ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
		ctx.fillRect(highlightColumn, 0, 1, target.height);
	}
	ctx.restore();

	ctx.beginPath();
	addCirclesToPath(ctx, cells, offsetY);
	ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
	ctx.lineWidth = 1;
	ctx.stroke();
}
