import { SwitchField } from '@/components/fields';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import type { LabelSize } from '@/templates/types';

/** The D11's print head is 12 mm (96 dots) wide, at 8 dots per mm */
export const LABEL_SIZES: { id: string; name: string; size: LabelSize }[] = [
	{ id: '40x12', name: '40 × 12 mm', size: { width: 313, height: 96 } },
	{ id: '30x12', name: '30 × 12 mm', size: { width: 233, height: 96 } },
	{ id: '26x12', name: '26 × 12 mm', size: { width: 201, height: 96 } },
	{ id: '22x12', name: '22 × 12 mm', size: { width: 169, height: 96 } },
	{ id: '50x12', name: '50 × 12 mm', size: { width: 393, height: 96 } },
	{ id: '75x12', name: '75 × 12 mm', size: { width: 593, height: 96 } },
	{ id: '109x12', name: '109 × 12.5 mm (cable)', size: { width: 865, height: 96 } },
	{
		// Niimbot "Twin Round": two 13 mm circles on a 14 mm wide label. The
		// print head only reaches the middle 12 mm (96 dots).
		id: '28x14-twin-round',
		name: '28 × 14 mm · twin round',
		size: {
			width: 224,
			height: 96,
			shape: { kind: 'circles', count: 2, diameter: 104 },
		},
	},
];

const sameSize = (a: LabelSize, b: LabelSize) =>
	a.width === b.width &&
	a.height === b.height &&
	a.shape?.kind === b.shape?.kind &&
	a.shape?.count === b.shape?.count &&
	a.shape?.diameter === b.shape?.diameter;

export const DEFAULT_LABEL_SIZE = LABEL_SIZES[0].size;

const validNumber = (v: unknown, min: number, max: number) =>
	typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

/** Repairs a saved label size, falling back to the default if it's invalid */
export function normalizeLabelSize(saved: unknown, fallback: LabelSize): LabelSize {
	const s = saved as Partial<LabelSize> | null;
	if (!s || !validNumber(s.width, 8, 2000) || !validNumber(s.height, 8, 96)) {
		return fallback;
	}
	const size: LabelSize = { width: s.width as number, height: s.height as number };
	const shape = s.shape;
	if (
		shape?.kind === 'circles' &&
		validNumber(shape.count, 1, 20) &&
		validNumber(shape.diameter, 4, 2000)
	) {
		size.shape = { kind: 'circles', count: shape.count, diameter: shape.diameter };
	}
	return size;
}

export function LabelSizeFields({
	value,
	onChange,
	separateCells,
	onSeparateCellsChange,
}: {
	value: LabelSize;
	onChange: (size: LabelSize) => void;
	separateCells: boolean;
	onSeparateCellsChange: (separate: boolean) => void;
}) {
	const preset = LABEL_SIZES.find((s) => sameSize(s.size, value));
	const clamp = (n: number, max: number) =>
		Math.max(8, Math.min(max, Math.round(n) || 8));

	return (
		<div className="grid gap-3">
			<Select
				value={preset?.id ?? 'custom'}
				onValueChange={(id) => {
					const p = LABEL_SIZES.find((s) => s.id === id);
					if (p) onChange(p.size);
				}}
			>
				<SelectTrigger className="w-full bg-background" aria-label="Label size">
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{LABEL_SIZES.map((s) => (
						<SelectItem key={s.id} value={s.id}>
							{s.name}
						</SelectItem>
					))}
					<SelectItem value="custom" disabled={!!preset}>
						Custom
					</SelectItem>
				</SelectContent>
			</Select>
			{value.shape?.kind === 'circles' ? (
				<>
					<p className="text-xs text-muted-foreground">
						{value.shape.count} round labels,{' '}
						{Math.round(value.shape.diameter / 8)} mm across. The print head
						only reaches the middle 12 mm, so the shaded top and bottom edges
						can't be printed.
					</p>
					<SwitchField
						label="Different design per circle"
						checked={separateCells}
						onCheckedChange={onSeparateCellsChange}
					/>
				</>
			) : (
				<div className="grid grid-cols-2 gap-3">
					<div className="relative">
						<Input
							type="number"
							min={8}
							max={2000}
							value={value.width}
							aria-label="Width in pixels"
							className="bg-background pr-8"
							onChange={(e) =>
								onChange({ ...value, width: clamp(Number(e.target.value), 2000) })
							}
						/>
						<span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
							W
						</span>
					</div>
					<div className="relative">
						<Input
							type="number"
							min={8}
							max={96}
							value={value.height}
							aria-label="Height in pixels"
							className="bg-background pr-8"
							onChange={(e) =>
								onChange({ ...value, height: clamp(Number(e.target.value), 96) })
							}
						/>
						<span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
							H
						</span>
					</div>
				</div>
			)}
		</div>
	);
}
