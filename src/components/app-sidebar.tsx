import { Bluetooth, BluetoothOff, Tag, TriangleAlert } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { FontsSection } from '@/components/fonts-section';
import { LabelSizeFields } from '@/components/label-size';
import {
	PrintButton,
	PrinterModelField,
	type PrintSettings,
	PrintSettingsFields,
} from '@/components/print-settings';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
	Sidebar,
	SidebarContent,
	SidebarFooter,
	SidebarGroup,
	SidebarGroupContent,
	SidebarGroupLabel,
	SidebarHeader,
	SidebarSeparator,
} from '@/components/ui/sidebar';
import type { PrinterModelInfo, PrintStatus } from '@/hooks/use-printer';
import { LABEL_TYPES, type PaperInfo, type RollInfo } from '@/lib/printer';
import type { LabelSize } from '@/templates/types';

function Group({ label, children }: { label: string; children: ReactNode }) {
	return (
		<SidebarGroup>
			<SidebarGroupLabel>{label}</SidebarGroupLabel>
			<SidebarGroupContent className="px-2">{children}</SidebarGroupContent>
		</SidebarGroup>
	);
}

function ConnectionBadge({
	deviceName,
	model,
}: {
	deviceName: string | null;
	model: PrinterModelInfo | null;
}) {
	if (!deviceName) {
		return (
			<Badge variant="outline" className="gap-1.5 text-muted-foreground">
				<BluetoothOff className="size-3" />
				Not connected
			</Badge>
		);
	}
	return (
		<Badge variant="secondary" className="max-w-36 gap-1.5" title={deviceName}>
			{model && !model.supported ? (
				<TriangleAlert className="size-3 text-amber-500" />
			) : (
				<Bluetooth className="size-3 text-blue-500" />
			)}
			<span className="truncate">{model?.name ?? deviceName}</span>
		</Badge>
	);
}

function PrinterDetails({
	model,
	roll,
	paper,
	onDisconnect,
}: {
	model: PrinterModelInfo | null;
	roll: RollInfo | null;
	paper: PaperInfo | null;
	onDisconnect: () => void;
}) {
	const rows: [string, string][] = [];
	rows.push([
		'Model',
		model ? `${model.name}${model.dpi ? ` · ${model.dpi} dpi` : ''}` : 'Unknown',
	]);
	if (paper) rows.push(['Labels', `${paper.lengthMm} × ${paper.widthMm} mm`]);
	if (roll) {
		rows.push(['Label type', LABEL_TYPES[roll.labelType] ?? `Type ${roll.labelType}`]);
		rows.push(['Roll', `${roll.totalLabels - roll.usedLabels} of ${roll.totalLabels} left`]);
	} else {
		rows.push(['Roll', 'No label info (not a genuine roll?)']);
	}
	return (
		<div className="grid gap-3">
			{model && !model.supported ? (
				<p className="flex gap-1.5 text-xs text-amber-600 dark:text-amber-400">
					<TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
					{model.name} isn't supported yet, so printing may not work.
				</p>
			) : null}
			<dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
				{rows.map(([k, v]) => (
					<div key={k} className="contents">
						<dt className="text-muted-foreground">{k}</dt>
						<dd className="truncate text-right font-medium">{v}</dd>
					</div>
				))}
			</dl>
			<Button variant="outline" size="sm" onClick={onDisconnect}>
				<BluetoothOff />
				Disconnect
			</Button>
		</div>
	);
}

export function AppSidebar({
	preview,
	printSettings,
	onPrintSettingsChange,
	labelSize,
	onLabelSizeChange,
	separateCells,
	onSeparateCellsChange,
	feedOffset,
	onFeedOffsetChange,
	printStatus,
	onPrint,
	canPrint,
	deviceName,
	printerModel,
	roll,
	paper,
	onConnect,
	onDisconnect,
	...props
}: ComponentProps<typeof Sidebar> & {
	printerModel: PrinterModelInfo | null;
	roll: RollInfo | null;
	paper: PaperInfo | null;
	onConnect: () => void;
	/** The label preview; omitted on mobile, where it's shown in the page */
	preview: ReactNode;
	printSettings: PrintSettings;
	onPrintSettingsChange: (value: PrintSettings) => void;
	labelSize: LabelSize;
	onLabelSizeChange: (size: LabelSize) => void;
	separateCells: boolean;
	onSeparateCellsChange: (separate: boolean) => void;
	feedOffset: number;
	onFeedOffsetChange: (offset: number) => void;
	printStatus: PrintStatus;
	onPrint: () => void;
	canPrint: boolean;
	deviceName: string | null;
	onDisconnect: () => void;
}) {
	return (
		<Sidebar {...props}>
			<SidebarHeader className="h-14 flex-row items-center gap-2 border-b px-4">
				<div className="flex size-7 shrink-0 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
					<Tag className="size-3.5" />
				</div>
				<span className="truncate text-sm font-semibold tracking-tight">
					Niimbot Label Maker
				</span>
				<div className="ml-auto">
					<ConnectionBadge deviceName={deviceName} model={printerModel} />
				</div>
			</SidebarHeader>
			<SidebarContent className="gap-0">
				{preview ? (
					<>
						<Group label="Preview">{preview}</Group>
						<SidebarSeparator className="mx-0" />
					</>
				) : null}
				<Group label="Printer">
					{deviceName ? (
						<PrinterDetails
							model={printerModel}
							roll={roll}
							paper={paper}
							onDisconnect={onDisconnect}
						/>
					) : (
						<PrinterModelField value={printSettings} onChange={onPrintSettingsChange} />
					)}
				</Group>
				<SidebarSeparator className="mx-0" />
				<Group label="Print settings">
					<PrintSettingsFields
						value={printSettings}
						onChange={onPrintSettingsChange}
						rollLabelType={roll?.labelType}
					/>
				</Group>
				<SidebarSeparator className="mx-0" />
				<Group label="Label size">
					<LabelSizeFields
						value={labelSize}
						onChange={onLabelSizeChange}
						separateCells={separateCells}
						onSeparateCellsChange={onSeparateCellsChange}
						feedOffset={feedOffset}
						onFeedOffsetChange={onFeedOffsetChange}
					/>
				</Group>
				<SidebarSeparator className="mx-0" />
				<Group label="Fonts">
					<FontsSection />
				</Group>
			</SidebarContent>
			<SidebarFooter className="border-t p-4">
				<PrintButton
					connected={!!deviceName}
					onConnect={onConnect}
					copies={printSettings.copies}
					status={printStatus}
					onPrint={onPrint}
					disabled={!canPrint}
				/>
			</SidebarFooter>
		</Sidebar>
	);
}
