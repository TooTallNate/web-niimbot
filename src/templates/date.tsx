import { Field, Section, SwitchField } from '@/components/fields';
import { ImageEditor } from '@/components/editors/image-editor';
import {
	FontField,
	FrameControls,
	TextLayoutControls,
} from '@/components/editors/layout-controls';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import type {
	ImageValue,
	LayoutOptions,
	TemplateDefinition,
	TextLine,
} from './types';

export type DateFormat = 'short' | 'medium' | 'long' | 'iso' | 'numeric';

export interface DateTemplateState extends LayoutOptions {
	title: string;
	dateLabel: string;
	/** ISO date (yyyy-mm-dd), or empty for today */
	date: string;
	showExpiry: boolean;
	expiryLabel: string;
	expiryDays: number;
	format: DateFormat;
	image: ImageValue | null;
}

function parseDate(iso: string) {
	if (!iso) return new Date();
	const [y, m, d] = iso.split('-').map(Number);
	return new Date(y, m - 1, d);
}

export function formatDate(date: Date, format: DateFormat) {
	switch (format) {
		case 'iso': {
			const p = (n: number) => String(n).padStart(2, '0');
			return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
		}
		case 'numeric':
			return date.toLocaleDateString();
		case 'short':
			return date.toLocaleDateString(undefined, {
				month: 'short',
				day: 'numeric',
			});
		case 'long':
			return date.toLocaleDateString(undefined, {
				weekday: 'short',
				month: 'long',
				day: 'numeric',
				year: 'numeric',
			});
		default:
			return date.toLocaleDateString(undefined, {
				month: 'short',
				day: 'numeric',
				year: 'numeric',
			});
	}
}

const textLine = (
	id: string,
	text: string,
	size: number,
	bold = false
): TextLine => ({ id, text, size, bold, italic: false, underline: false });

const withLabel = (label: string, value: string) =>
	label.trim() ? `${label.trim()} ${value}` : value;

export const dateTemplate: TemplateDefinition<DateTemplateState> = {
	id: 'date',
	name: 'Date label',
	toLayout(s) {
		const date = parseDate(s.date);
		const lines: TextLine[] = [];
		if (s.title.trim()) lines.push(textLine('title', s.title, 22, true));
		lines.push(
			textLine('date', withLabel(s.dateLabel, formatDate(date, s.format)), 14)
		);
		if (s.showExpiry) {
			const expiry = new Date(date);
			expiry.setDate(expiry.getDate() + s.expiryDays);
			lines.push(
				textLine(
					'expiry',
					withLabel(s.expiryLabel, formatDate(expiry, s.format)),
					14,
					true
				)
			);
		}
		return { ...s, lines };
	},
	Editor({ value, onChange }) {
		const patch = (p: Partial<DateTemplateState>) =>
			onChange({ ...value, ...p });
		return (
			<div className="grid gap-6">
				<Section title="Contents">
					<div className="grid gap-4 sm:grid-cols-2">
						<Field label="Item" className="sm:col-span-2">
							{(id) => (
								<Input
									id={id}
									value={value.title}
									placeholder="Leftover soup"
									onChange={(e) => patch({ title: e.target.value })}
								/>
							)}
						</Field>
						<Field label="Date label">
							{(id) => (
								<Input
									id={id}
									value={value.dateLabel}
									placeholder="Made"
									onChange={(e) => patch({ dateLabel: e.target.value })}
								/>
							)}
						</Field>
						<Field label="Date" hint="Leave empty to always use today">
							{(id) => (
								<Input
									id={id}
									type="date"
									value={value.date}
									onChange={(e) => patch({ date: e.target.value })}
								/>
							)}
						</Field>
						<Field label="Date format" className="sm:col-span-2">
							{(id) => (
								<Select
									value={value.format}
									onValueChange={(v) => patch({ format: v as DateFormat })}
								>
									<SelectTrigger id={id} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										{(
											['short', 'medium', 'long', 'numeric', 'iso'] as const
										).map((f) => (
											<SelectItem key={f} value={f}>
												{formatDate(new Date(), f)}
											</SelectItem>
										))}
									</SelectContent>
								</Select>
							)}
						</Field>
					</div>
					<SwitchField
						label="Expiry date"
						description="Adds a second date a number of days later"
						checked={value.showExpiry}
						onCheckedChange={(showExpiry) => patch({ showExpiry })}
					/>
					{value.showExpiry ? (
						<div className="grid gap-4 sm:grid-cols-2">
							<Field label="Expiry label">
								{(id) => (
									<Input
										id={id}
										value={value.expiryLabel}
										onChange={(e) => patch({ expiryLabel: e.target.value })}
									/>
								)}
							</Field>
							<Field label="Days later">
								{(id) => (
									<Input
										id={id}
										type="number"
										min={0}
										value={value.expiryDays}
										onChange={(e) =>
											patch({
												expiryDays: Math.max(0, Number(e.target.value) || 0),
											})
										}
									/>
								)}
							</Field>
						</div>
					) : null}
				</Section>
				<Section title="Text">
					<FontField value={value} onChange={patch} />
					<TextLayoutControls
						value={value}
						onChange={patch}
						hasImage={!!value.image}
					/>
				</Section>
				<Section title="Image">
					<ImageEditor
						image={value.image}
						options={value}
						onChange={(image, options) => patch({ image, ...options })}
					/>
				</Section>
				<Section title="Frame">
					<FrameControls value={value} onChange={patch} />
				</Section>
			</div>
		);
	},
};
