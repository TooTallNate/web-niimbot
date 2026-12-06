import { type ReactNode, useEffect, useRef, useState } from 'react';
import { loadFont } from '@/lib/fonts';
import { maskToShape } from '@/lib/label-shape';
import { compileJSX, drawSvgToCanvas, renderToSvg } from '@/lib/render';
import { TEMPLATES } from '@/templates';
import { buildLayout, layoutFonts, normalizeSpec } from '@/templates/layout';
import type { LabelSize, LayoutOptions } from '@/templates/types';

export type LabelSource =
	/** One state per die-cut cell, or a single state shared by all of them */
	| { kind: 'design'; templateId: string; states: LayoutOptions[] }
	| { kind: 'code'; code: string; defaultFont: string };

/**
 * Builds the element tree for a template design. Fonts are loaded first so
 * text can be measured to fit the label.
 */
export async function buildDesignElement(
	templateId: string,
	states: LayoutOptions[],
	size: LabelSize
) {
	const template = TEMPLATES[templateId];
	if (!template) throw new Error(`Unknown template "${templateId}"`);
	const list = (Array.isArray(states) ? states : [states]).filter(Boolean);
	if (list.length === 0) throw new Error('There is no design to render');
	const specs = list.map((s) => normalizeSpec(template.toLayout(s)));
	await Promise.all(
		specs.flatMap(layoutFonts).map((r) => loadFont(r).catch(() => null))
	);
	return { element: buildLayout(specs, size), defaultFont: specs[0].font };
}

async function buildElement(
	source: LabelSource,
	size: LabelSize
): Promise<{ element: ReactNode; defaultFont: string }> {
	if (source.kind === 'code') {
		return {
			element: await compileJSX(source.code, size),
			defaultFont: source.defaultFont,
		};
	}
	return buildDesignElement(source.templateId, source.states, size);
}

export function useLabelRender(source: LabelSource, size: LabelSize) {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	if (!canvasRef.current && typeof document !== 'undefined') {
		canvasRef.current = document.createElement('canvas');
	}
	const [version, setVersion] = useState(0);
	const [error, setError] = useState<string | null>(null);
	const [missingFonts, setMissingFonts] = useState<string[]>([]);
	const [rendering, setRendering] = useState(false);
	const seq = useRef(0);

	useEffect(() => {
		const id = ++seq.current;
		const canvas = canvasRef.current;
		if (!canvas) return;
		const timer = setTimeout(
			async () => {
				setRendering(true);
				try {
					const { element, defaultFont } = await buildElement(source, size);
					const result = await renderToSvg(element, {
						width: size.width,
						height: size.height,
						defaultFont,
					});
					if (id !== seq.current) return;
					canvas.width = size.width;
					canvas.height = size.height;
					await drawSvgToCanvas(result.svg, canvas);
					if (id !== seq.current) return;
					maskToShape(canvas, size);
					setMissingFonts(result.missingFonts);
					setError(null);
					setVersion((v) => v + 1);
				} catch (err) {
					if (id !== seq.current) return;
					console.error(err);
					setError(err instanceof Error ? err.message : String(err));
				} finally {
					if (id === seq.current) setRendering(false);
				}
			},
			source.kind === 'code' ? 250 : 80
		);
		return () => clearTimeout(timer);
	}, [source, size]);

	return {
		canvas: canvasRef.current,
		version,
		error,
		missingFonts,
		rendering,
	};
}
