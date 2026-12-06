import { useId, type ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { cn } from '@/lib/utils';

export function Field({
	label,
	hint,
	className,
	children,
}: {
	label: ReactNode;
	hint?: ReactNode;
	className?: string;
	children: (id: string) => ReactNode;
}) {
	const id = useId();
	return (
		<div className={cn('grid gap-2', className)}>
			<Label htmlFor={id}>{label}</Label>
			{children(id)}
			{hint ? (
				<p className="text-xs text-muted-foreground">{hint}</p>
			) : null}
		</div>
	);
}

export function Section({
	title,
	description,
	children,
}: {
	title: ReactNode;
	description?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section className="grid gap-4 border-t pt-5 first:border-t-0 first:pt-0">
			<div className="grid gap-1">
				<h3 className="text-sm font-semibold">{title}</h3>
				{description ? (
					<p className="text-xs text-muted-foreground">{description}</p>
				) : null}
			</div>
			{children}
		</section>
	);
}

export function SliderField({
	label,
	value,
	onChange,
	min,
	max,
	step = 1,
	unit = '',
	className,
}: {
	label: ReactNode;
	value: number;
	onChange: (value: number) => void;
	min: number;
	max: number;
	step?: number;
	unit?: string;
	className?: string;
}) {
	const id = useId();
	return (
		<div className={cn('grid gap-3', className)}>
			<div className="flex items-center justify-between">
				<Label htmlFor={id}>{label}</Label>
				<span className="text-xs tabular-nums text-muted-foreground">
					{value}
					{unit}
				</span>
			</div>
			<Slider
				id={id}
				value={[value]}
				min={min}
				max={max}
				step={step}
				onValueChange={([v]) => onChange(v)}
			/>
		</div>
	);
}

export function SwitchField({
	label,
	description,
	checked,
	onCheckedChange,
	className,
}: {
	label: ReactNode;
	description?: ReactNode;
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	className?: string;
}) {
	const id = useId();
	return (
		<div className={cn('flex items-center justify-between gap-4', className)}>
			<div className="grid gap-1">
				<Label htmlFor={id}>{label}</Label>
				{description ? (
					<p className="text-xs text-muted-foreground">{description}</p>
				) : null}
			</div>
			<Switch
				id={id}
				checked={checked}
				onCheckedChange={onCheckedChange}
			/>
		</div>
	);
}
