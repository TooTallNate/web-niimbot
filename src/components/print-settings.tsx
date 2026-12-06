import { Loader2, Printer, TriangleAlert } from 'lucide-react';
import { Field, SliderField } from '@/components/fields';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { bluetoothSupported, type PrintStatus } from '@/hooks/use-printer';
import { DITHER_ALGORITHMS, type DitherAlgorithm } from '@/lib/print';

export interface PrintSettings {
	dither: DitherAlgorithm;
	threshold: number;
	density: number;
	copies: number;
	namePrefix: string;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
	dither: 'atkinson',
	threshold: 128,
	density: 3,
	copies: 1,
	namePrefix: 'D11',
};

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
	typeof v === 'number' && Number.isFinite(v)
		? Math.min(max, Math.max(min, Math.round(v)))
		: fallback;

/** Repairs saved print settings, keeping whatever is still valid */
export function normalizePrintSettings(saved: unknown, fallback: PrintSettings): PrintSettings {
	const s = (saved && typeof saved === 'object' ? saved : {}) as Partial<PrintSettings>;
	return {
		dither: DITHER_ALGORITHMS.some((a) => a.value === s.dither)
			? (s.dither as DitherAlgorithm)
			: fallback.dither,
		threshold: clampInt(s.threshold, 0, 255, fallback.threshold),
		density: clampInt(s.density, 1, 5, fallback.density),
		copies: clampInt(s.copies, 1, 99, fallback.copies),
		namePrefix:
			typeof s.namePrefix === 'string' && s.namePrefix ? s.namePrefix : fallback.namePrefix,
	};
}

const PRINTER_MODELS = [
	{ prefix: 'D11', name: 'D11 / D110' },
	{ prefix: 'D101', name: 'D101' },
	{ prefix: 'D', name: 'Any D-series' },
];

function statusText(status: PrintStatus) {
	switch (status.state) {
		case 'connecting':
			return 'Connecting…';
		case 'printing':
			return `Sending line ${status.line} of ${status.total}`;
		case 'finishing':
			return status.copies > 1
				? `Printed ${status.page} of ${status.copies}`
				: 'Finishing…';
		default:
			return '';
	}
}

function progressValue(status: PrintStatus) {
	if (status.state === 'printing') return (status.line / status.total) * 100;
	if (status.state === 'finishing') return 100;
	return 0;
}

export function PrintSettingsFields({
	value,
	onChange,
}: {
	value: PrintSettings;
	onChange: (value: PrintSettings) => void;
}) {
	const patch = (p: Partial<PrintSettings>) => onChange({ ...value, ...p });
	const algorithm = DITHER_ALGORITHMS.find((a) => a.value === value.dither);

	return (
		<div className="grid gap-4">
			<div className="grid grid-cols-2 gap-3">
				<Field label="Copies">
					{(id) => (
						<Input
							id={id}
							type="number"
							min={1}
							max={99}
							value={value.copies}
							className="bg-background"
							onChange={(e) =>
								patch({
									copies: Math.max(1, Math.min(99, Number(e.target.value) || 1)),
								})
							}
						/>
					)}
				</Field>
				<Field label="Printer">
					{(id) => (
						<Select
							value={value.namePrefix}
							onValueChange={(namePrefix) => patch({ namePrefix })}
						>
							<SelectTrigger id={id} className="w-full bg-background">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{PRINTER_MODELS.map((m) => (
									<SelectItem key={m.prefix} value={m.prefix}>
										{m.name}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					)}
				</Field>
			</div>
			<Field label="Dithering">
				{(id) => (
					<Select
						value={value.dither}
						onValueChange={(v) => patch({ dither: v as DitherAlgorithm })}
					>
						<SelectTrigger id={id} className="w-full bg-background">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							{DITHER_ALGORITHMS.map((a) => (
								<SelectItem key={a.value} value={a.value}>
									{a.label}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				)}
			</Field>
			{algorithm?.usesThreshold ? (
				<SliderField
					label="Threshold"
					value={value.threshold}
					min={0}
					max={255}
					onChange={(threshold) => patch({ threshold })}
				/>
			) : null}
			<SliderField
				label="Darkness"
				value={value.density}
				min={1}
				max={5}
				onChange={(density) => patch({ density })}
			/>
		</div>
	);
}

export function PrintButton({
	copies,
	status,
	onPrint,
	disabled,
}: {
	copies: number;
	status: PrintStatus;
	onPrint: () => void;
	disabled?: boolean;
}) {
	const busy = status.state !== 'idle';
	return (
		<div className="grid gap-2">
			{!bluetoothSupported ? (
				<Alert variant="destructive">
					<TriangleAlert />
					<AlertTitle>Web Bluetooth unavailable</AlertTitle>
					<AlertDescription>
						Printing needs a browser with Web Bluetooth, like Chrome or Edge.
					</AlertDescription>
				</Alert>
			) : null}
			<Button
				size="lg"
				className="w-full"
				disabled={busy || disabled || !bluetoothSupported}
				onClick={onPrint}
			>
				{busy ? <Loader2 className="animate-spin" /> : <Printer />}
				{busy ? 'Printing…' : copies > 1 ? `Print ${copies} labels` : 'Print label'}
			</Button>
			{busy ? (
				<div className="grid gap-1.5">
					<Progress value={progressValue(status)} />
					<p className="text-xs text-muted-foreground">{statusText(status)}</p>
				</div>
			) : null}
		</div>
	);
}
