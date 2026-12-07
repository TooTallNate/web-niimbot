import { Bluetooth, Loader2, Printer, TriangleAlert } from 'lucide-react';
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
import { LABEL_TYPES } from '@/lib/printer';

export interface PrintSettings {
	dither: DitherAlgorithm;
	threshold: number;
	density: number;
	copies: number;
	namePrefix: string;
	/** `auto` uses the type the label roll says it is */
	labelType: 'auto' | number;
}

export const DEFAULT_PRINT_SETTINGS: PrintSettings = {
	dither: 'atkinson',
	threshold: 128,
	density: 3,
	copies: 1,
	namePrefix: 'D11',
	labelType: 'auto',
};

/** D-series printers (D11, D110, D101) only accept densities 1-3 */
export const MAX_DENSITY = 3;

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
		density: clampInt(s.density, 1, MAX_DENSITY, fallback.density),
		copies: clampInt(s.copies, 1, 99, fallback.copies),
		namePrefix:
			typeof s.namePrefix === 'string' && s.namePrefix ? s.namePrefix : fallback.namePrefix,
		labelType:
			typeof s.labelType === 'number' && LABEL_TYPES[s.labelType] ? s.labelType : 'auto',
	};
}

const PRINTER_PREFIXES = [
	{ prefix: 'D11', name: 'D11 / D110' },
	{ prefix: 'D101', name: 'D101' },
	{ prefix: 'D', name: 'Any D-series' },
];

function statusText(status: PrintStatus) {
	switch (status.state) {
		case 'connecting':
			return 'Connecting…';
		case 'printing':
			return status.steps > 1
				? `Sending page ${status.step + 1} of ${status.steps}`
				: 'Sending label…';
		case 'finishing':
			return status.total > 1 ? `Printed ${status.printed} of ${status.total}` : 'Finishing…';
		default:
			return '';
	}
}

function progressValue(status: PrintStatus) {
	if (status.state === 'printing') return status.progress * 100;
	if (status.state === 'finishing') return 100;
	return 0;
}

export function PrintSettingsFields({
	value,
	onChange,
	rollLabelType,
}: {
	value: PrintSettings;
	onChange: (value: PrintSettings) => void;
	/** The type the connected label roll says it is */
	rollLabelType?: number;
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
				<Field label="Label type">
					{(id) => (
						<Select
							value={String(value.labelType)}
							onValueChange={(v) =>
								patch({ labelType: v === 'auto' ? 'auto' : Number(v) })
							}
						>
							<SelectTrigger id={id} className="w-full bg-background">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="auto">
									{rollLabelType !== undefined && LABEL_TYPES[rollLabelType]
										? `Auto · ${LABEL_TYPES[rollLabelType]}`
										: 'Auto'}
								</SelectItem>
								{Object.entries(LABEL_TYPES).map(([type, name]) => (
									<SelectItem key={type} value={type}>
										{name}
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
				value={Math.min(value.density, MAX_DENSITY)}
				min={1}
				max={MAX_DENSITY}
				onChange={(density) => patch({ density })}
			/>
		</div>
	);
}

/** Before connecting: which printers to look for */
export function PrinterModelField({
	value,
	onChange,
}: {
	value: PrintSettings;
	onChange: (value: PrintSettings) => void;
}) {
	return (
		<Field
			label="Printer model"
			hint="Connect to read the loaded labels and start printing."
		>
			{(id) => (
				<Select
					value={value.namePrefix}
					onValueChange={(namePrefix) => onChange({ ...value, namePrefix })}
				>
					<SelectTrigger id={id} className="w-full bg-background">
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{PRINTER_PREFIXES.map((m) => (
							<SelectItem key={m.prefix} value={m.prefix}>
								{m.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			)}
		</Field>
	);
}

/** Connects to the printer, then prints once connected */
export function PrintButton({
	connected,
	onConnect,
	copies,
	status,
	onPrint,
	disabled,
}: {
	connected: boolean;
	onConnect: () => void;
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
			{connected ? (
				<Button
					size="lg"
					className="w-full"
					disabled={busy || disabled}
					onClick={onPrint}
				>
					{busy ? <Loader2 className="animate-spin" /> : <Printer />}
					{busy ? 'Printing…' : copies > 1 ? `Print ${copies} labels` : 'Print label'}
				</Button>
			) : (
				<Button
					size="lg"
					className="w-full"
					disabled={busy || !bluetoothSupported}
					onClick={onConnect}
				>
					{busy ? <Loader2 className="animate-spin" /> : <Bluetooth />}
					{busy ? 'Connecting…' : 'Connect printer'}
				</Button>
			)}
			{status.state === 'printing' || status.state === 'finishing' ? (
				<div className="grid gap-1.5">
					<Progress value={progressValue(status)} />
					<p className="text-xs text-muted-foreground">{statusText(status)}</p>
				</div>
			) : null}
		</div>
	);
}
