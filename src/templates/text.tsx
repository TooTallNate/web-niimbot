import { Section } from '@/components/fields';
import { ImageEditor } from '@/components/editors/image-editor';
import {
	FontField,
	FrameControls,
	TextLayoutControls,
} from '@/components/editors/layout-controls';
import { LinesEditor } from '@/components/editors/lines-editor';
import type {
	ImageValue,
	LayoutOptions,
	TemplateDefinition,
	TextLine,
} from './types';

export interface TextTemplateState extends LayoutOptions {
	lines: TextLine[];
	image: ImageValue | null;
}

export const textTemplate: TemplateDefinition<TextTemplateState> = {
	id: 'text',
	name: 'Text & image',
	toLayout: (state) => state,
	Editor({ value, onChange }) {
		const patch = (p: Partial<TextTemplateState>) =>
			onChange({ ...value, ...p });
		return (
			<div className="grid gap-6">
				<Section title="Text">
					<FontField value={value} onChange={patch} />
					<LinesEditor
						lines={value.lines}
						onChange={(lines) => patch({ lines })}
					/>
				</Section>
				<Section
					title="Image"
					description="Shown beside the text. Text is left-aligned next to an image unless you choose otherwise."
				>
					<ImageEditor
						image={value.image}
						options={value}
						onChange={(image, options) => patch({ image, ...options })}
					/>
				</Section>
				<Section title="Layout">
					<TextLayoutControls
						value={value}
						onChange={patch}
						hasImage={!!value.image}
					/>
				</Section>
				<Section title="Frame">
					<FrameControls value={value} onChange={patch} />
				</Section>
			</div>
		);
	},
};
