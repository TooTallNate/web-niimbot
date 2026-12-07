import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';

export interface TextLine {
	id: string;
	text: string;
	size: number;
	bold: boolean;
	italic: boolean;
	underline: boolean;
	/** Overrides the template's font for this line */
	font?: string;
}

export type ImageValue =
	| { kind: 'upload'; src: string; width: number; height: number }
	| { kind: 'icon'; name: string; strokeWidth: number }
	| { kind: 'qr'; text: string };

export type TextAlign = 'auto' | 'left' | 'center' | 'right';
export type Position = 'left' | 'center' | 'right';
export type FitMode = 'none' | 'shrink' | 'fill';

/** Options shared by every template, which control how content is laid out */
export interface LayoutOptions {
	font: string;
	align: TextAlign;
	position: Position;
	lineHeight: number;
	fit: FitMode;
	padding: number;
	/** Height of the image as a percentage of the available height */
	imageSize: number;
	imageSide: 'left' | 'right';
	/** Space between the image and the text, in pixels */
	gap: number;
	border: number;
	radius: number;
	invert: boolean;
}

export interface LayoutSpec extends LayoutOptions {
	lines: TextLine[];
	image: ImageValue | null;
}

/** Die-cut circles, evenly spaced along the length of the label */
export interface LabelShape {
	kind: 'circles';
	count: number;
	/** Diameter in pixels. May be larger than the printable height. */
	diameter: number;
	/**
	 * Distance between circle centers, in pixels. Defaults to spacing them
	 * evenly across the width; set it when the printed width is shorter than
	 * the physical label.
	 */
	pitch?: number;
}

export interface LabelSize {
	width: number;
	height: number;
	shape?: LabelShape;
}

export interface TemplateEditorProps<S> {
	value: S;
	onChange: (value: S) => void;
}

export interface TemplateDefinition<S extends LayoutOptions = LayoutOptions> {
	id: string;
	name: string;
	/** Converts the template's state into a generic layout */
	toLayout(state: S): LayoutSpec;
	Editor: ComponentType<TemplateEditorProps<S>>;
}

export interface TemplatePreset {
	id: string;
	templateId: string;
	name: string;
	description: string;
	icon: LucideIcon;
	create(): LayoutOptions;
}
