import * as React from 'react';
import satori, { type Font, init } from 'satori/standalone';
import satoriWasmUrl from 'satori/layout.wasm?url';
import type { LabelSize } from '@/templates/types';
import { labelCells } from './label-shape';
import {
	DEFAULT_FONT,
	ensureFonts,
	type FontRequest,
	type FontStyle,
	isGenericFamily,
	parseFontFamilyList,
} from './fonts';

/**
 * Compiles a JSX expression (as written in the code editor) into a React
 * element. The label's `width` and `height`, and the die-cut circles of
 * shaped labels (`cells`), are available as variables.
 */
export async function compileJSX(
	code: string,
	size: LabelSize
): Promise<React.ReactNode> {
	const { transform } = await import('sucrase');
	const js = transform(`(${code}\n)`, {
		transforms: ['jsx'],
		production: true,
	}).code;
	return new Function('React', 'width', 'height', 'cells', `return ${js}`)(
		React,
		size.width,
		size.height,
		labelCells(size) ?? []
	);
}

interface Inherited {
	families: string[];
	weight: number;
	style: FontStyle;
}

const BOLD_TAGS = new Set(['b', 'strong', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
const ITALIC_TAGS = new Set(['i', 'em', 'cite', 'var', 'dfn']);

function parseWeight(value: unknown, inherited: number): number {
	if (typeof value === 'number') return value;
	if (typeof value !== 'string') return inherited;
	if (value === 'bold' || value === 'bolder') return 700;
	if (value === 'normal') return 400;
	if (value === 'lighter') return 300;
	const n = Number(value);
	return Number.isFinite(n) ? n : inherited;
}

/**
 * Walks a React element tree and collects every font family / weight / style
 * combination that is used to render text, so they can be loaded for satori.
 */
export function collectFontRequests(
	node: React.ReactNode,
	defaultFamily: string = DEFAULT_FONT
): FontRequest[] {
	const out = new Map<string, FontRequest>();

	const add = (inh: Inherited) => {
		// Request every family in the list: the first one that resolves is
		// what satori will use
		for (const family of inh.families) {
			if (isGenericFamily(family)) continue;
			out.set(`${family}:${inh.weight}:${inh.style}`, {
				family,
				weight: inh.weight,
				style: inh.style,
			});
		}
	};

	const walk = (n: React.ReactNode, inh: Inherited, depth: number) => {
		if (depth > 200 || n == null || typeof n === 'boolean') return;
		if (typeof n === 'string' || typeof n === 'number') {
			if (String(n).trim()) add(inh);
			return;
		}
		if (Array.isArray(n)) {
			for (const c of n) walk(c, inh, depth + 1);
			return;
		}
		if (!React.isValidElement(n)) return;
		const props = (n.props ?? {}) as {
			style?: React.CSSProperties;
			children?: React.ReactNode;
		};
		if (typeof n.type === 'function') {
			// Satori renders function components by calling them
			try {
				walk(
					(n.type as (p: unknown) => React.ReactNode)(props),
					inh,
					depth + 1
				);
			} catch {
				// Ignore; satori will report the error
			}
			return;
		}
		const next: Inherited = { ...inh };
		if (typeof n.type === 'string') {
			if (BOLD_TAGS.has(n.type)) next.weight = 700;
			if (ITALIC_TAGS.has(n.type)) next.style = 'italic';
		}
		const style = props.style;
		if (style) {
			if (typeof style.fontFamily === 'string') {
				const list = parseFontFamilyList(style.fontFamily);
				if (list.length) next.families = list;
			}
			next.weight = parseWeight(style.fontWeight, next.weight);
			if (style.fontStyle === 'italic' || style.fontStyle === 'oblique') {
				next.style = 'italic';
			} else if (style.fontStyle === 'normal') {
				next.style = 'normal';
			}
		}
		walk(props.children, next, depth + 1);
	};

	walk(node, { families: [defaultFamily], weight: 400, style: 'normal' }, 0);
	return [...out.values()];
}

let satoriReady: Promise<void> | null = null;

function initSatori() {
	if (!satoriReady) {
		satoriReady = init(fetch(satoriWasmUrl));
		satoriReady.catch(() => {
			satoriReady = null;
		});
	}
	return satoriReady;
}

export interface RenderResult {
	svg: string;
	missingFonts: string[];
}

export async function renderToSvg(
	node: React.ReactNode,
	opts: { width: number; height: number; defaultFont?: string }
): Promise<RenderResult> {
	const defaultFont = opts.defaultFont || DEFAULT_FONT;
	const [{ fonts, missing }] = await Promise.all([
		ensureFonts(
			collectFontRequests(node, defaultFont),
			defaultFont
		),
		initSatori(),
	]);
	const svg = await satori(node as React.ReactElement, {
		width: opts.width,
		height: opts.height,
		// Weights are always multiples of 100 between 100 and 900
		fonts: fonts as Font[],
	});
	return { svg, missingFonts: missing };
}

export function drawSvgToCanvas(
	svg: string,
	canvas: HTMLCanvasElement
): Promise<void> {
	return new Promise((resolve, reject) => {
		const ctx = canvas.getContext('2d', { willReadFrequently: true });
		if (!ctx) return reject(new Error('Failed to get 2d context'));
		const url = URL.createObjectURL(
			new Blob([svg], { type: 'image/svg+xml' })
		);
		const img = new Image();
		img.onload = () => {
			ctx.reset();
			ctx.fillStyle = 'white';
			ctx.fillRect(0, 0, canvas.width, canvas.height);
			ctx.drawImage(img, 0, 0);
			URL.revokeObjectURL(url);
			resolve();
		};
		img.onerror = () => {
			URL.revokeObjectURL(url);
			reject(new Error('Failed to load rendered SVG'));
		};
		img.src = url;
	});
}

// ---------------------------------------------------------------------------
// Serializing an element tree back to JSX (for "Edit as code")
// ---------------------------------------------------------------------------

function jsString(s: string) {
	return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
}

function styleToJSX(style: Record<string, unknown>, indent: string): string {
	const entries = Object.entries(style).filter(([, v]) => v !== undefined);
	if (entries.length === 0) return '{}';
	const inner = entries
		.map(
			([k, v]) =>
				`${indent}  ${/^[a-z_$][\w$]*$/i.test(k) ? k : jsString(k)}: ${typeof v === 'number' ? v : jsString(String(v))},`
		)
		.join('\n');
	return `{\n${inner}\n${indent}}`;
}

function needsJSXEscape(s: string) {
	return /[{}<>]/.test(s) || s !== s.trim() || s.includes('\n');
}

export function elementToJSX(node: React.ReactNode, indent = ''): string {
	if (node == null || typeof node === 'boolean') return '';
	if (typeof node === 'string' || typeof node === 'number') {
		const s = String(node);
		return indent + (needsJSXEscape(s) ? `{${jsString(s)}}` : s);
	}
	if (Array.isArray(node)) {
		return node
			.map((c) => elementToJSX(c, indent))
			.filter(Boolean)
			.join('\n');
	}
	if (!React.isValidElement(node) || typeof node.type !== 'string') {
		return '';
	}
	const { children, style, ...rest } = node.props as Record<
		string,
		unknown
	> & { children?: React.ReactNode; style?: Record<string, unknown> };
	const attrs: string[] = [];
	for (const [k, v] of Object.entries(rest)) {
		if (v === undefined || k === 'key') continue;
		if (typeof v === 'string') attrs.push(`${k}=${JSON.stringify(v)}`);
		else attrs.push(`${k}={${JSON.stringify(v)}}`);
	}
	if (style && Object.keys(style).length) {
		attrs.push(`style={${styleToJSX(style, `${indent}  `)}}`);
	}
	const multiline = attrs.some((a) => a.includes('\n')) || attrs.length > 2;
	const open = multiline
		? `${indent}<${node.type}\n${attrs.map((a) => `${indent}  ${a}`).join('\n')}\n${indent}`
		: `${indent}<${node.type}${attrs.map((a) => ` ${a}`).join('')}`;
	const kids = React.Children.toArray(children);
	if (kids.length === 0) return `${open}${multiline ? '' : ' '}/>`;
	const body = elementToJSX(kids, `${indent}  `);
	return `${open}>\n${body}\n${indent}</${node.type}>`;
}
