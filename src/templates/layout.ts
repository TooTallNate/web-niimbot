import { createElement as h, type CSSProperties, type ReactElement } from 'react';
import { type FontRequest, measureText } from '@/lib/fonts';
import { type LabelCell, labelCells } from '@/lib/label-shape';
import { iconToDataUrl } from './icons';
import { qrToDataUrl } from './qr';
import type { LabelSize, LayoutOptions, LayoutSpec, TextLine } from './types';

export const DEFAULT_LAYOUT: LayoutOptions = {
	font: 'Geist',
	align: 'auto',
	position: 'center',
	lineHeight: 1.15,
	fit: 'shrink',
	padding: 6,
	imageSize: 100,
	imageSide: 'left',
	gap: 10,
	border: 0,
	radius: 0,
	invert: false,
};

let nextId = 0;
function lineId() {
	return `l${Date.now().toString(36)}${(nextId++).toString(36)}`;
}

export function line(text: string, opts: Partial<TextLine> = {}): TextLine {
	return {
		id: lineId(),
		text,
		size: 16,
		bold: false,
		italic: false,
		underline: false,
		...opts,
	};
}

const lineFamily = (spec: LayoutSpec, l: TextLine) => l.font || spec.font;

/** The fonts which must be loaded before a layout can be measured */
export function layoutFonts(spec: LayoutSpec): FontRequest[] {
	return spec.lines.map((l) => ({
		family: lineFamily(spec, l),
		weight: l.bold ? 700 : 400,
		style: l.italic ? 'italic' : 'normal',
	}));
}

interface ResolvedImage {
	src: string;
	width: number;
	height: number;
}

function resolveImage(
	spec: LayoutSpec,
	availW: number,
	availH: number
): ResolvedImage | null {
	const { image } = spec;
	if (!image) return null;
	const color = spec.invert ? 'white' : 'black';
	let h = Math.max(1, (availH * spec.imageSize) / 100);
	if (image.kind === 'qr') {
		const qr = qrToDataUrl(image.text, color);
		// Snap to a whole number of pixels per module so it stays scannable
		const scale = Math.floor(h / qr.modules);
		if (scale >= 1) h = scale * qr.modules;
		return { src: qr.src, width: h, height: h };
	}
	if (image.kind === 'icon') {
		return {
			src: iconToDataUrl(image.name, image.strokeWidth, color),
			width: h,
			height: h,
		};
	}
	let w = (h * image.width) / image.height;
	const maxW = availW * 0.7;
	if (w > maxW) {
		h = (h * maxW) / w;
		w = maxW;
	}
	return { src: image.src, width: w, height: h };
}

const hasText = (spec: LayoutSpec) => spec.lines.some((l) => l.text.trim());

/**
 * How much the text must be scaled to fit in a box of the given size (before
 * the fit mode is applied). Text is measured with the same font files satori
 * uses.
 */
function rawFitScale(spec: LayoutSpec, w: number, h: number): number {
	const img = resolveImage(spec, w, h);
	const gap = img ? spec.gap : 0;
	const textW = Math.max(1, w - (img ? img.width + gap : 0));
	let blockW = 0;
	let blockH = 0;
	for (const l of spec.lines) {
		const lw = measureText(l.text, {
			family: lineFamily(spec, l),
			weight: l.bold ? 700 : 400,
			style: l.italic ? 'italic' : 'normal',
			size: l.size,
		});
		blockW = Math.max(blockW, lw);
		blockH += l.size * spec.lineHeight;
	}
	// Leave a small margin for differences between browser and satori text
	// shaping
	return Math.min(textW / Math.max(blockW, 1), h / Math.max(blockH, 1)) * 0.98;
}

/**
 * The image and text of a layout, arranged to fit within a box.
 */
function buildContent(
	spec: LayoutSpec,
	boxW: number,
	boxH: number
): ReactElement[] {
	const lines = spec.lines;
	const text = hasText(spec);
	const img = resolveImage(spec, boxW, boxH);
	const gap = img && text ? spec.gap : 0;

	let scale = 1;
	if (spec.fit !== 'none' && text) {
		const fitScale = rawFitScale(spec, boxW, boxH);
		scale = spec.fit === 'fill' ? fitScale : Math.min(1, fitScale);
	}

	const align =
		spec.align === 'auto' ? (img ? 'left' : 'center') : spec.align;
	const alignItems =
		align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';

	const children: ReactElement[] = [];
	if (img) {
		children.push(
			h('img', {
				key: 'img',
				src: img.src,
				width: Math.round(img.width),
				height: Math.round(img.height),
				style: { flexShrink: 0 },
			})
		);
	}
	if (img && text) {
		children.push(
			h('div', { key: 'gap', style: { width: gap, flexShrink: 0 } })
		);
	}
	if (text) {
		children.push(
			h(
				'div',
				{
					key: 'text',
					style: {
						display: 'flex',
						flexDirection: 'column',
						alignItems,
						justifyContent: 'center',
					},
				},
				lines.map((l) => {
					const style: CSSProperties = {
						fontSize: Math.round(l.size * scale * 10) / 10,
						lineHeight: spec.lineHeight,
						whiteSpace: 'pre',
					};
					if (l.font) style.fontFamily = l.font;
					if (l.bold) style.fontWeight = 700;
					if (l.italic) style.fontStyle = 'italic';
					if (l.underline) style.textDecoration = 'underline';
					return h('div', { key: l.id, style }, l.text || '\u00a0');
				})
			)
		);
	}
	return children;
}

function contentStyle(spec: LayoutSpec): CSSProperties {
	return {
		display: 'flex',
		flexDirection: spec.imageSide === 'right' ? 'row-reverse' : 'row',
		alignItems: 'center',
		justifyContent:
			spec.position === 'left'
				? 'flex-start'
				: spec.position === 'right'
					? 'flex-end'
					: 'center',
	};
}

const colors = (spec: LayoutSpec) => ({
	fg: spec.invert ? 'white' : 'black',
	bg: spec.invert ? 'black' : 'white',
});

function buildRectLayout(spec: LayoutSpec, size: LabelSize): ReactElement {
	const inset = spec.padding + spec.border;
	const innerW = Math.max(1, size.width - inset * 2);
	const innerH = Math.max(1, size.height - inset * 2);
	const { fg, bg } = colors(spec);
	const root: CSSProperties = {
		...contentStyle(spec),
		width: '100%',
		height: '100%',
		// Satori defaults to content-box
		boxSizing: 'border-box',
		padding: spec.padding,
		backgroundColor: bg,
		color: fg,
		fontFamily: spec.font,
	};
	if (spec.border > 0) root.border = `${spec.border}px solid ${fg}`;
	if (spec.radius > 0) root.borderRadius = spec.radius;
	return h('div', { style: root }, buildContent(spec, innerW, innerH));
}

/**
 * Picks the box inside a circle where the content can be largest. Text
 * usually fits better in a box that is wider than it is tall.
 */
function bestBoxInCircle(spec: LayoutSpec, r: number, maxH: number) {
	const square = Math.min(r * Math.SQRT2, maxH);
	let best = { w: square, h: square, score: -1 };
	if (spec.fit === 'none' || !hasText(spec)) return best;
	const top = Math.min(2 * r, maxH);
	for (let k = 0; k <= 16; k++) {
		const bh = top * (0.25 + (0.75 * k) / 16);
		const bw = 2 * Math.sqrt(Math.max(0, r * r - (bh / 2) ** 2));
		if (bw < 1) continue;
		const score = rawFitScale(spec, bw, bh);
		if (score > best.score) best = { w: bw, h: bh, score };
	}
	return best;
}

function buildCirclesLayout(
	specs: LayoutSpec[],
	size: LabelSize,
	cells: LabelCell[]
): ReactElement {
	const children = cells.map((cell, i) => {
		const spec = specs[i] ?? specs[0];
		const { fg, bg } = colors(spec);
		// Keep a pixel away from the die-cut edge, to allow for alignment
		const frameR = cell.r - 1;
		const innerR = Math.max(4, frameR - spec.border - spec.padding);
		// The content must also stay within the print head's reach
		const maxH = Math.max(4, size.height - 2 * Math.max(2, spec.padding / 2));
		const box = bestBoxInCircle(spec, innerR, maxH);
		const circle: CSSProperties = {
			position: 'absolute',
			left: cell.cx - frameR,
			top: cell.cy - frameR,
			width: frameR * 2,
			height: frameR * 2,
			boxSizing: 'border-box',
			display: 'flex',
			alignItems: 'center',
			justifyContent: 'center',
			borderRadius: '50%',
			backgroundColor: bg,
			color: fg,
			fontFamily: spec.font,
		};
		if (spec.border > 0) circle.border = `${spec.border}px solid ${fg}`;
		return h(
			'div',
			{ key: i, style: circle },
			h(
				'div',
				{
					style: {
						...contentStyle(spec),
						width: box.w,
						height: box.h,
						flexShrink: 0,
					},
				},
				buildContent(spec, box.w, box.h)
			)
		);
	});
	return h(
		'div',
		{
			style: {
				display: 'flex',
				position: 'relative',
				width: '100%',
				height: '100%',
				backgroundColor: 'white',
				fontFamily: specs[0].font,
			},
		},
		children
	);
}

/**
 * Lays out an image and lines of text on a label. For labels with die-cut
 * circles, each circle gets its own layout (or the first one is repeated).
 */
export function buildLayout(specs: LayoutSpec[], size: LabelSize): ReactElement {
	const list = (Array.isArray(specs) ? specs : [specs]).filter(Boolean).map(normalizeSpec);
	if (list.length === 0) list.push(normalizeSpec({} as LayoutSpec));
	const cells = labelCells(size);
	if (cells) return buildCirclesLayout(list, size, cells);
	return buildRectLayout(list[0], size);
}

const num = (v: unknown, fallback: number) =>
	typeof v === 'number' && Number.isFinite(v) ? v : fallback;

function normalizeLine(l: Partial<TextLine>, i: number): TextLine {
	return {
		id: typeof l.id === 'string' ? l.id : `line-${i}`,
		text: typeof l.text === 'string' ? l.text : String(l.text ?? ''),
		size: Math.max(1, num(l.size, 16)),
		bold: !!l.bold,
		italic: !!l.italic,
		underline: !!l.underline,
		font: typeof l.font === 'string' && l.font ? l.font : undefined,
	};
}

/**
 * Fills in anything missing or invalid (e.g. from a design saved by an older
 * version), so a bad value can never break rendering.
 */
export function normalizeSpec(spec: Partial<LayoutSpec>): LayoutSpec {
	const d = DEFAULT_LAYOUT;
	const lines = Array.isArray(spec.lines)
		? spec.lines.filter((l) => l && typeof l === 'object').map(normalizeLine)
		: [];
	const image =
		spec.image &&
		typeof spec.image === 'object' &&
		['upload', 'icon', 'qr'].includes(spec.image.kind)
			? spec.image
			: null;
	return {
		font: typeof spec.font === 'string' && spec.font ? spec.font : d.font,
		align: spec.align ?? d.align,
		position: spec.position ?? d.position,
		lineHeight: Math.max(0.5, num(spec.lineHeight, d.lineHeight)),
		fit: spec.fit ?? d.fit,
		padding: Math.max(0, num(spec.padding, d.padding)),
		imageSize: Math.min(100, Math.max(1, num(spec.imageSize, d.imageSize))),
		imageSide: spec.imageSide === 'right' ? 'right' : 'left',
		gap: Math.max(0, num(spec.gap, d.gap)),
		border: Math.max(0, num(spec.border, d.border)),
		radius: Math.max(0, num(spec.radius, d.radius)),
		invert: !!spec.invert,
		lines,
		image,
	};
}
