import { Bluetooth, BluetoothOff, Tag } from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { FontsSection } from '@/components/fonts-section';
import { LabelSizeFields } from '@/components/label-size';
import { PrintButton, type PrintSettings, PrintSettingsFields } from '@/components/print-settings';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import type { PrintStatus } from '@/hooks/use-printer';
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
	onDisconnect,
}: {
	deviceName: string | null;
	onDisconnect: () => void;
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
		<Tooltip>
			<TooltipTrigger asChild>
				<Badge
					variant="secondary"
					className="max-w-36 cursor-pointer gap-1.5"
					onClick={onDisconnect}
				>
					<Bluetooth className="size-3 text-blue-500" />
					<span className="truncate">{deviceName}</span>
				</Badge>
			</TooltipTrigger>
			<TooltipContent>Click to disconnect</TooltipContent>
		</Tooltip>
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
	printStatus,
	onPrint,
	canPrint,
	deviceName,
	onDisconnect,
	...props
}: ComponentProps<typeof Sidebar> & {
	/** The label preview; omitted on mobile, where it's shown in the page */
	preview: ReactNode;
	printSettings: PrintSettings;
	onPrintSettingsChange: (value: PrintSettings) => void;
	labelSize: LabelSize;
	onLabelSizeChange: (size: LabelSize) => void;
	separateCells: boolean;
	onSeparateCellsChange: (separate: boolean) => void;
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
					<ConnectionBadge deviceName={deviceName} onDisconnect={onDisconnect} />
				</div>
			</SidebarHeader>
			<SidebarContent className="gap-0">
				{preview ? (
					<>
						<Group label="Preview">{preview}</Group>
						<SidebarSeparator className="mx-0" />
					</>
				) : null}
				<Group label="Print settings">
					<PrintSettingsFields value={printSettings} onChange={onPrintSettingsChange} />
				</Group>
				<SidebarSeparator className="mx-0" />
				<Group label="Label size">
					<LabelSizeFields
						value={labelSize}
						onChange={onLabelSizeChange}
						separateCells={separateCells}
						onSeparateCellsChange={onSeparateCellsChange}
					/>
				</Group>
				<SidebarSeparator className="mx-0" />
				<Group label="Fonts">
					<FontsSection />
				</Group>
			</SidebarContent>
			<SidebarFooter className="border-t p-4">
				<PrintButton
					copies={printSettings.copies}
					status={printStatus}
					onPrint={onPrint}
					disabled={!canPrint}
				/>
			</SidebarFooter>
		</Sidebar>
	);
}
