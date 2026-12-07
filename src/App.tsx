import { Code, LayoutTemplate, TriangleAlert } from 'lucide-react';
import {
	type CSSProperties,
	lazy,
	Suspense,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from 'react';
import { toast } from 'sonner';
import { AppSidebar } from '@/components/app-sidebar';
import { DEFAULT_CODE } from '@/components/default-code';
import { ErrorBoundary } from '@/components/error-boundary';
import { ErrorDialog, type ErrorDialogState } from '@/components/error-dialog';
import { uploadFontFiles } from '@/components/font-picker';
import {
	DEFAULT_LABEL_SIZE,
	findLabelSize,
	labelSizeKey,
	normalizeLabelSize,
} from '@/components/label-size';
import { LabelPreview, type PreviewMode } from '@/components/label-preview';
import { ModeToggle } from '@/components/mode-toggle';
import {
	DEFAULT_PRINT_SETTINGS,
	MAX_DENSITY,
	normalizePrintSettings,
	type PrintSettings,
} from '@/components/print-settings';
import { TemplateEditor, TemplateGallery } from '@/components/template-designer';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { SidebarInset, SidebarProvider, SidebarTrigger } from '@/components/ui/sidebar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { buildDesignElement, type LabelSource, useLabelRender } from '@/hooks/use-label-render';
import { useIsMobile } from '@/hooks/use-mobile';
import {
	boolean,
	numberRecord,
	oneOf,
	recordOfObjects,
	string,
	usePersistentState,
} from '@/hooks/use-persistent-state';
import { usePrinter } from '@/hooks/use-printer';
import { DEFAULT_FONT, loadCatalog, loadCustomFonts, loadLocalFontsIfPermitted } from '@/lib/fonts';
import {
	ditheredImageData,
	getDitherFn,
	imageToPrintLines,
	shiftPrintLines,
} from '@/lib/print';
import { elementToJSX } from '@/lib/render';
import { getPreset } from '@/templates';
import { normalizeSpec } from '@/templates/layout';
import type { LabelSize, LayoutOptions } from '@/templates/types';

const CodeEditor = lazy(() => import('@/components/code-editor'));

type Mode = 'design' | 'code';

const FONT_FILE_RE = /\.(ttf|otf|woff|ttc)$/i;

interface CodeOrigin {
	/** Hash of the design the code was generated from */
	hash: string;
	/** Whether the code was edited by hand since */
	edited: boolean;
}

function normalizeCodeOrigin(saved: unknown): CodeOrigin | null {
	const o = saved as Partial<CodeOrigin> | null;
	return o && typeof o.hash === 'string' && typeof o.edited === 'boolean'
		? { hash: o.hash, edited: o.edited }
		: null;
}

/** FNV-1a, to cheaply tell whether a design changed */
function hashString(str: string) {
	let h = 0x811c9dc5;
	for (let i = 0; i < str.length; i++) {
		h ^= str.charCodeAt(i);
		h = Math.imul(h, 0x01000193);
	}
	return (h >>> 0).toString(36);
}

export default function App() {
	const [mode, setMode] = usePersistentState<Mode>('mode', 'design', oneOf('design', 'code'));
	const [presetId, setPresetId] = usePersistentState('preset', 'return-address', string);
	const [designs, setDesigns] = usePersistentState<Record<string, LayoutOptions>>(
		'designs',
		{},
		recordOfObjects
	);
	const [code, setCode] = usePersistentState('code', DEFAULT_CODE, string);
	const [codeFont, setCodeFont] = usePersistentState('code-font', DEFAULT_FONT, string);
	const [labelSize, setLabelSize] = usePersistentState<LabelSize>(
		'label-size',
		DEFAULT_LABEL_SIZE,
		normalizeLabelSize
	);
	const [printSettings, setPrintSettings] = usePersistentState<PrintSettings>(
		'print-settings',
		DEFAULT_PRINT_SETTINGS,
		normalizePrintSettings
	);
	const [previewMode, setPreviewMode] = useState<PreviewMode>('print');
	const printer = usePrinter();
	useEffect(() => {
		const model = printer.model;
		if (model && !model.supported) {
			toast.warning(`${model.name} isn't supported yet`, {
				description:
					model.dpi === 300
						? 'This printer uses a newer protocol and a 300 dpi print head, so printing will probably fail or come out the wrong size.'
						: 'Printing may not work with this model.',
			});
		}
	}, [printer.model?.id]);
	const isMobile = useIsMobile();

	useEffect(() => {
		loadCustomFonts();
		loadLocalFontsIfPermitted();
		loadCatalog().catch(() => {});
	}, []);

	// Font files dropped anywhere on the page are added as custom fonts
	useEffect(() => {
		const isFileDrag = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
		const onDragOver = (e: DragEvent) => {
			if (isFileDrag(e)) e.preventDefault();
		};
		const onDrop = (e: DragEvent) => {
			const fonts = [...(e.dataTransfer?.files ?? [])].filter((f) => FONT_FILE_RE.test(f.name));
			if (isFileDrag(e)) e.preventDefault();
			if (fonts.length) uploadFontFiles(fonts);
		};
		window.addEventListener('dragover', onDragOver);
		window.addEventListener('drop', onDrop);
		return () => {
			window.removeEventListener('dragover', onDragOver);
			window.removeEventListener('drop', onDrop);
		};
	}, []);

	const [separateCells, setSeparateCells] = usePersistentState('separate-cells', false, boolean);
	const [feedOffsets, setFeedOffsets] = usePersistentState<Record<string, number>>(
		'feed-offsets',
		{},
		numberRecord
	);
	const labelKey = labelSizeKey(labelSize);
	const feedOffset = feedOffsets[labelKey] ?? 0;
	const [activeCell, setActiveCell] = useState(0);

	const preset = getPreset(presetId);
	const cellCount = separateCells ? (labelSize.shape?.count ?? 1) : 1;
	const editingCell = Math.min(activeCell, cellCount - 1);
	// Each die-cut circle can have its own design, stored next to the first one
	const designKey = useCallback(
		(cell: number) => (cell === 0 ? preset.id : `${preset.id}@${cell + 1}`),
		[preset.id]
	);
	const states = useMemo(() => {
		// Saved designs may be from an older version, so merge them over the
		// defaults and repair the shared layout fields
		const repair = (state: LayoutOptions) => ({ ...state, ...normalizeSpec(state) });
		const first = repair({ ...preset.create(), ...designs[preset.id] });
		return Array.from({ length: cellCount }, (_, i) =>
			i === 0 ? first : repair({ ...first, ...designs[designKey(i)] })
		);
	}, [preset, designs, cellCount, designKey]);
	const design = states[editingCell];

	useEffect(() => {
		if (!designs[preset.id]) {
			setDesigns((d) => ({ ...d, [preset.id]: preset.create() }));
		}
	}, [preset, designs, setDesigns]);

	const source = useMemo<LabelSource>(
		() =>
			mode === 'code'
				? { kind: 'code', code, defaultFont: codeFont }
				: { kind: 'design', templateId: preset.templateId, states },
		[mode, code, codeFont, preset.templateId, states]
	);

	const render = useLabelRender(source, labelSize);
	const dither = useMemo(
		() => getDitherFn(printSettings.dither, printSettings.threshold),
		[printSettings.dither, printSettings.threshold]
	);

	const [errorDialog, setErrorDialog] = useState<ErrorDialogState | null>(null);
	// "Try again" runs the latest version of an action, with current settings
	const actionsRef = useRef({ print: () => {}, connect: () => {} });

	const print = useCallback(async () => {
		const canvas = render.canvas;
		// Never print a preview that doesn't match the current design
		if (
			!canvas ||
			render.error ||
			canvas.width !== labelSize.width ||
			canvas.height !== labelSize.height
		) {
			toast.error('The preview is out of date', {
				description: render.error ?? 'Wait for the preview to update, then try again.',
			});
			return;
		}
		const image = ditheredImageData(canvas, dither);
		if (!image) return;
		try {
			const lines = shiftPrintLines(imageToPrintLines(image), feedOffset);
			await printer.print([{ lines, start: 0 }], {
				density: Math.min(printSettings.density, MAX_DENSITY),
				copies: printSettings.copies,
				labelType: printSettings.labelType === 'auto' ? undefined : printSettings.labelType,
			});
			toast.success(printSettings.copies > 1 ? `Printed ${printSettings.copies} labels` : 'Label printed');
		} catch (err) {
			console.error(err);
			setErrorDialog({
				title: "The label didn't print",
				error: err,
				retry: () => actionsRef.current.print(),
			});
		}
	}, [render.canvas, render.error, labelSize, feedOffset, dither, printer, printSettings]);

	const connect = useCallback(async () => {
		try {
			const client = await printer.connect(printSettings.namePrefix);
			// Switch to the size of the loaded labels, if the printer says
			const paper = client.paper;
			const match = paper && findLabelSize(paper.lengthMm, paper.widthMm);
			if (match && labelSizeKey(labelSize) !== match.id) {
				const previous = labelSize;
				setLabelSize(match.size);
				toast.success(`Detected ${match.name} labels`, {
					description: 'The label size was changed to match.',
					action: { label: 'Undo', onClick: () => setLabelSize(previous) },
				});
			}
		} catch (err) {
			// The user closed the Bluetooth device chooser
			if (err instanceof DOMException && err.name === 'NotFoundError') return;
			console.error(err);
			setErrorDialog({
				title: "Couldn't connect to the printer",
				error: err,
				retry: () => actionsRef.current.connect(),
			});
		}
	}, [printer, printSettings.namePrefix, labelSize, setLabelSize]);

	useEffect(() => {
		actionsRef.current = { print, connect };
	}, [print, connect]);

	// Which design the code was generated from, and whether it was edited
	// since. Unedited code always follows the current design.
	const [codeOrigin, setCodeOrigin] = usePersistentState<CodeOrigin | null>(
		'code-origin',
		null,
		normalizeCodeOrigin
	);
	const designHash = useMemo(
		() => hashString(JSON.stringify([preset.templateId, states, labelSize])),
		[preset.templateId, states, labelSize]
	);
	// Code saved before origins were tracked counts as edited, unless it's the
	// example, so it's never replaced without asking
	const codeEdited = codeOrigin ? codeOrigin.edited : code !== DEFAULT_CODE;
	const codeIsStale = codeOrigin?.hash !== designHash;

	const loadDesignAsCode = useCallback(async () => {
		try {
			const { element, defaultFont } = await buildDesignElement(preset.templateId, states, labelSize);
			setCode(`${elementToJSX(element)}\n`);
			setCodeFont(defaultFont);
			setCodeOrigin({ hash: designHash, edited: false });
			return true;
		} catch (err) {
			toast.error('Could not convert the design to code', {
				description: err instanceof Error ? err.message : String(err),
			});
			return false;
		}
	}, [preset.templateId, states, labelSize, designHash, setCode, setCodeFont, setCodeOrigin]);

	const changeMode = useCallback(
		(next: Mode) => {
			// Show the current design, unless the code was edited by hand
			if (next === 'code' && codeIsStale && !codeEdited) loadDesignAsCode();
			setMode(next);
		},
		[codeIsStale, codeEdited, loadDesignAsCode, setMode]
	);

	const editAsCode = useCallback(async () => {
		const prev = { code, codeFont, codeOrigin };
		if (!(await loadDesignAsCode())) return;
		setMode('code');
		if (codeEdited && codeIsStale) {
			toast.success('Design converted to code', {
				description: 'Your edited code was replaced.',
				action: {
					label: 'Undo',
					onClick: () => {
						setCode(prev.code);
						setCodeFont(prev.codeFont);
						setCodeOrigin(prev.codeOrigin);
					},
				},
			});
		}
	}, [code, codeFont, codeOrigin, codeEdited, codeIsStale, loadDesignAsCode, setMode, setCode, setCodeFont, setCodeOrigin]);

	const onCodeChange = useCallback(
		(next: string) => {
			setCode(next);
			setCodeOrigin((o) => (o?.edited ? o : { hash: o?.hash ?? '', edited: true }));
		},
		[setCode, setCodeOrigin]
	);

	// Rows are sent with the position adjustment applied
	const highlightColumn =
		printer.status.state === 'printing' ? printer.status.column - feedOffset : undefined;

	const preview = (
		<ErrorBoundary title="The preview crashed">
			<div className="grid gap-2">
				<LabelPreview
					source={render.canvas}
					version={render.version}
					dither={dither}
					mode={previewMode}
					onModeChange={setPreviewMode}
					highlightColumn={highlightColumn}
					rendering={render.rendering}
					size={labelSize}
				/>
				{render.error ? (
					<Alert variant="destructive" className="py-2">
						<TriangleAlert />
						<AlertTitle className="text-xs">Couldn't update the preview</AlertTitle>
						<AlertDescription className="text-xs">
							<p className="line-clamp-3 font-mono break-words">{render.error}</p>
							{render.version > 0 ? (
								<p>Showing the last version that worked. Printing is paused until it's fixed.</p>
							) : null}
						</AlertDescription>
					</Alert>
				) : null}
			</div>
		</ErrorBoundary>
	);

	return (
		<SidebarProvider style={{ '--sidebar-width': '24rem' } as CSSProperties}>
			<AppSidebar
				preview={isMobile ? null : preview}
				printSettings={printSettings}
				onPrintSettingsChange={setPrintSettings}
				labelSize={labelSize}
				onLabelSizeChange={setLabelSize}
				separateCells={separateCells}
				onSeparateCellsChange={setSeparateCells}
				feedOffset={feedOffset}
				onFeedOffsetChange={(offset) => setFeedOffsets((o) => ({ ...o, [labelKey]: offset }))}
				printStatus={printer.status}
				onPrint={print}
				canPrint={render.version > 0 && !render.error}
				deviceName={printer.deviceName}
				printerModel={printer.model}
				roll={printer.roll}
				paper={printer.paper}
				onConnect={connect}
				onDisconnect={printer.disconnect}
			/>
			<SidebarInset className="min-w-0">
				<Tabs value={mode} onValueChange={(v) => changeMode(v as Mode)} className="gap-0">
					<header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur">
						<SidebarTrigger className="-ml-1" />
						<Separator orientation="vertical" className="mx-1 data-[orientation=vertical]:h-4" />
						<TabsList>
							<TabsTrigger value="design" className="px-3">
								<LayoutTemplate />
								Templates
							</TabsTrigger>
							<TabsTrigger value="code" className="px-3">
								<Code />
								Code
							</TabsTrigger>
						</TabsList>
						<div className="ml-auto">
							<ModeToggle />
						</div>
					</header>
					{isMobile ? (
						<div className="sticky top-14 z-10 border-b bg-background p-3">{preview}</div>
					) : null}
					<div className="@container mx-auto w-full max-w-5xl p-4 md:p-6">
						<TabsContent value="design" className="grid gap-4">
							<TemplateGallery value={preset.id} onSelect={setPresetId} />
							<ErrorBoundary
								title="This template's editor crashed"
								resetKey={`${preset.id}:${editingCell}`}
								onReset={() =>
									setDesigns((d) => ({ ...d, [designKey(editingCell)]: preset.create() }))
								}
								resetLabel="Reset design"
							>
								<TemplateEditor
									presetId={preset.id}
									state={design}
									cellCount={cellCount}
									cell={editingCell}
									onCellChange={setActiveCell}
									onChange={(state) => setDesigns((d) => ({ ...d, [designKey(editingCell)]: state }))}
									onReset={() =>
										setDesigns((d) => ({ ...d, [designKey(editingCell)]: preset.create() }))
									}
									onEditAsCode={editAsCode}
								/>
							</ErrorBoundary>
						</TabsContent>
						<TabsContent value="code">
							<ErrorBoundary title="The code editor crashed">
								<Suspense
									fallback={
										<Card className="flex h-[560px] items-center justify-center text-sm text-muted-foreground">
											Loading editor…
										</Card>
									}
								>
									<CodeEditor
										code={code}
										onChange={onCodeChange}
										staleDesign={codeEdited && codeIsStale}
										onLoadDesign={editAsCode}
										defaultFont={codeFont}
										onDefaultFontChange={setCodeFont}
										error={render.error}
										missingFonts={render.missingFonts}
										labelHeight={labelSize.height}
									/>
								</Suspense>
							</ErrorBoundary>
						</TabsContent>
					</div>
				</Tabs>
			</SidebarInset>
			<ErrorDialog state={errorDialog} onClose={() => setErrorDialog(null)} />
		</SidebarProvider>
	);
}
