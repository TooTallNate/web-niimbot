import {
	AlignCenter,
	AlignLeft,
	AlignRight,
	Sparkles,
} from 'lucide-react';
import { Field, GroupField, SliderField, SwitchField } from '@/components/fields';
import { FontPicker } from '@/components/font-picker';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import type { FitMode, LayoutOptions, Position, TextAlign } from '@/templates/types';

export function FontField({
	value,
	onChange,
}: {
	value: LayoutOptions;
	onChange: (patch: Partial<LayoutOptions>) => void;
}) {
	return (
		<Field
			label="Font"
			hint="Any Google Font, an installed font, or upload your own. Lines can override it."
		>
			{(id) => (
				<FontPicker
					id={id}
					value={value.font}
					onChange={(font) => font && onChange({ font })}
				/>
			)}
		</Field>
	);
}

export function TextLayoutControls({
	value,
	onChange,
	hasImage,
}: {
	value: LayoutOptions;
	onChange: (patch: Partial<LayoutOptions>) => void;
	hasImage: boolean;
}) {
	return (
		<div className="grid gap-5">
			<div className="grid gap-4 sm:grid-cols-2">
				<GroupField label="Text alignment">
					{(labelId) => (
						<ToggleGroup
							aria-labelledby={labelId}
							type="single"
							variant="outline"
							size="sm"
							value={value.align}
							onValueChange={(v) => v && onChange({ align: v as TextAlign })}
							className="w-full"
						>
							<ToggleGroupItem
								value="auto"
								className="flex-1"
								title={
									hasImage
										? 'Automatic: left-aligned next to an image'
										: 'Automatic: centered'
								}
							>
								<Sparkles />
								Auto
							</ToggleGroupItem>
							<ToggleGroupItem value="left" className="flex-1" aria-label="Left">
								<AlignLeft />
							</ToggleGroupItem>
							<ToggleGroupItem value="center" className="flex-1" aria-label="Center">
								<AlignCenter />
							</ToggleGroupItem>
							<ToggleGroupItem value="right" className="flex-1" aria-label="Right">
								<AlignRight />
							</ToggleGroupItem>
						</ToggleGroup>
					)}
				</GroupField>
				<GroupField label="Content position">
					{(labelId) => (
						<ToggleGroup
							aria-labelledby={labelId}
							type="single"
							variant="outline"
							size="sm"
							value={value.position}
							onValueChange={(v) => v && onChange({ position: v as Position })}
							className="w-full"
						>
							<ToggleGroupItem value="left" className="flex-1">
								Left
							</ToggleGroupItem>
							<ToggleGroupItem value="center" className="flex-1">
								Center
							</ToggleGroupItem>
							<ToggleGroupItem value="right" className="flex-1">
								Right
							</ToggleGroupItem>
						</ToggleGroup>
					)}
				</GroupField>
				<Field label="Text sizing">
					{(id) => (
						<Select
							value={value.fit}
							onValueChange={(v) => onChange({ fit: v as FitMode })}
						>
							<SelectTrigger id={id} className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="shrink">Shrink to fit</SelectItem>
								<SelectItem value="fill">Fill the label</SelectItem>
								<SelectItem value="none">Exact sizes</SelectItem>
							</SelectContent>
						</Select>
					)}
				</Field>
				<SliderField
					label="Line height"
					value={value.lineHeight}
					min={0.8}
					max={2}
					step={0.05}
					onChange={(lineHeight) => onChange({ lineHeight })}
				/>
			</div>
		</div>
	);
}

export function FrameControls({
	value,
	onChange,
}: {
	value: LayoutOptions;
	onChange: (patch: Partial<LayoutOptions>) => void;
}) {
	return (
		<div className="grid gap-5">
			<div className="grid gap-4 sm:grid-cols-2">
				<SliderField
					label="Padding"
					value={value.padding}
					min={0}
					max={30}
					unit="px"
					onChange={(padding) => onChange({ padding })}
				/>
				<SliderField
					label="Border"
					value={value.border}
					min={0}
					max={8}
					unit="px"
					onChange={(border) => onChange({ border })}
				/>
				<SliderField
					label="Corner radius"
					value={value.radius}
					min={0}
					max={48}
					unit="px"
					onChange={(radius) => onChange({ radius })}
				/>
			</div>
			<SwitchField
				label="Invert colors"
				description="White text on a black background"
				checked={value.invert}
				onCheckedChange={(invert) => onChange({ invert })}
			/>
		</div>
	);
}
