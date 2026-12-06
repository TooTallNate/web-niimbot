import { Circle, Code, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
	Card,
	CardAction,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from '@/components/ui/card';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { getPreset, PRESETS, TEMPLATES } from '@/templates';
import type { LayoutOptions } from '@/templates/types';

export function TemplateGallery({
	value,
	onSelect,
}: {
	value: string;
	onSelect: (presetId: string) => void;
}) {
	return (
		<div className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-5">
			{PRESETS.map((p) => (
				<button
					key={p.id}
					type="button"
					onClick={() => onSelect(p.id)}
					aria-pressed={p.id === value}
					className={cn(
						'group flex flex-col gap-2 rounded-xl border bg-card p-3 text-left transition-all hover:border-foreground/20 hover:shadow-sm',
						p.id === value && 'border-primary ring-1 ring-primary'
					)}
				>
					<span
						className={cn(
							'flex size-8 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors',
							p.id === value && 'bg-primary text-primary-foreground'
						)}
					>
						<p.icon className="size-4" />
					</span>
					<span className="grid gap-0.5">
						<span className="text-sm leading-tight font-medium">{p.name}</span>
						<span className="line-clamp-2 text-xs text-muted-foreground">
							{p.description}
						</span>
					</span>
				</button>
			))}
		</div>
	);
}

export function TemplateEditor({
	presetId,
	state,
	cellCount,
	cell,
	onCellChange,
	onChange,
	onReset,
	onEditAsCode,
}: {
	presetId: string;
	state: LayoutOptions;
	/** Number of die-cut circles with their own design */
	cellCount: number;
	cell: number;
	onCellChange: (cell: number) => void;
	onChange: (state: LayoutOptions) => void;
	onReset: () => void;
	onEditAsCode: () => void;
}) {
	const preset = getPreset(presetId);
	const template = TEMPLATES[preset.templateId];
	const Editor = template.Editor;
	return (
		<Card>
			<CardHeader>
				<CardTitle>{preset.name}</CardTitle>
				<CardDescription>{preset.description}</CardDescription>
				<CardAction className="flex gap-1">
					<Button variant="ghost" size="sm" onClick={onReset}>
						<RotateCcw />
						Reset
					</Button>
					<Button variant="outline" size="sm" onClick={onEditAsCode}>
						<Code />
						Edit as code
					</Button>
				</CardAction>
			</CardHeader>
			<CardContent className="grid gap-6">
				{cellCount > 1 ? (
					<ToggleGroup
						type="single"
						variant="outline"
						value={String(cell)}
						onValueChange={(v) => v && onCellChange(Number(v))}
						className="w-full"
						aria-label="Circle to edit"
					>
						{Array.from({ length: cellCount }, (_, i) => (
							<ToggleGroupItem key={i} value={String(i)} className="flex-1">
								<Circle />
								Circle {i + 1}
							</ToggleGroupItem>
						))}
					</ToggleGroup>
				) : null}
				<Editor key={cell} value={state} onChange={onChange} />
			</CardContent>
		</Card>
	);
}
