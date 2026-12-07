import Editor from '@monaco-editor/react';
import csstypeDecl from 'csstype/index.d.ts?raw';
import { Info, LayoutTemplate, TriangleAlert } from 'lucide-react';
import type * as Monaco from 'monaco-editor';
import { useCallback, useRef } from 'react';
import reactGlobalDecl from '@/assets/global.d.ts?raw';
import reactIndexDecl from '@/assets/index.d.ts?raw';
import jsxRuntimeDecl from '@/assets/jsx-runtime.d.ts?raw';
import { FontPicker } from '@/components/font-picker';
import { useTheme } from '@/components/theme-provider';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardAction } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useMonacoVim } from '@/hooks/use-monaco-vim';
import { blobToDataURL, blobToImageDimensions, pasteSvgAsBlob } from '@/lib/util';


function useResolvedTheme() {
	const { theme } = useTheme();
	if (theme !== 'system') return theme;
	return typeof window !== 'undefined' &&
		window.matchMedia('(prefers-color-scheme: dark)').matches
		? 'dark'
		: 'light';
}

export default function CodeEditor({
	code,
	onChange,
	defaultFont,
	onDefaultFontChange,
	error,
	missingFonts,
	labelHeight,
	staleDesign,
	onLoadDesign,
}: {
	/** The code was edited by hand, and the design has changed since */
	staleDesign: boolean;
	/** Replaces the code with the current design */
	onLoadDesign: () => void;
	code: string;
	onChange: (code: string) => void;
	defaultFont: string;
	onDefaultFontChange: (font: string) => void;
	error: string | null;
	missingFonts: string[];
	labelHeight: number;
}) {
	const theme = useResolvedTheme();
	const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
	const monacoRef = useRef<typeof Monaco | null>(null);
	const statusBarRef = useRef<HTMLDivElement>(null);
	const vim = useMonacoVim(editorRef, statusBarRef);
	const labelHeightRef = useRef(labelHeight);
	labelHeightRef.current = labelHeight;

	const insertImage = useCallback(async (blob: Blob, range: Monaco.IRange) => {
		const editor = editorRef.current;
		if (!editor) return;
		const [dataUrl, dims] = await Promise.all([
			blobToDataURL(blob),
			blobToImageDimensions(blob),
		]);
		const height = Math.min(dims.height, labelHeightRef.current);
		const width = Math.round((dims.width * height) / dims.height);
		editor.executeEdits('insert-image', [
			{
				range,
				text: `<img width={${width}} height={${height}} src="${dataUrl}" />`,
				forceMoveMarkers: true,
			},
		]);
	}, []);

	return (
		<Card className="gap-4 overflow-hidden pb-0">
			<CardHeader>
				<CardTitle>JSX</CardTitle>
				<CardDescription>
					Rendered with{' '}
					<a
						className="underline underline-offset-2"
						href="https://github.com/vercel/satori#css"
						target="_blank"
						rel="noreferrer"
					>
						Satori
					</a>
					. Use any Google Font in <code className="font-mono text-xs">fontFamily</code>,
					and the <code className="font-mono text-xs">width</code> and{' '}
					<code className="font-mono text-xs">height</code> variables
					(round labels also have{' '}
					<code className="font-mono text-xs">cells</code>). Drop or paste
					images to insert them.
				</CardDescription>
				<CardAction className="flex items-center gap-2">
					<Switch
						id="vim-mode"
						checked={vim.enabled}
						onCheckedChange={vim.setEnabled}
					/>
					<Label htmlFor="vim-mode" className="whitespace-nowrap">
						Vim
					</Label>
				</CardAction>
			</CardHeader>
			<CardContent className="grid gap-3">
				<div className="flex items-center gap-3">
					<Label htmlFor="code-default-font" className="shrink-0 text-sm">
						Default font
					</Label>
					<FontPicker
						id="code-default-font"
						value={defaultFont}
						size="sm"
						className="max-w-64"
						onChange={(f) => f && onDefaultFontChange(f)}
					/>
				</div>
				{staleDesign ? (
					<Alert>
						<Info />
						<AlertTitle>This isn't your current design</AlertTitle>
						<AlertDescription className="grid gap-2">
							<p>
								You've edited this code, and the design in Templates has changed
								since. Your edits are kept until you replace them.
							</p>
							<Button
								size="sm"
								variant="outline"
								className="justify-self-start"
								onClick={onLoadDesign}
							>
								<LayoutTemplate />
								Load current design
							</Button>
						</AlertDescription>
					</Alert>
				) : null}
				{error ? (
					<Alert variant="destructive">
						<TriangleAlert />
						<AlertTitle>Render error</AlertTitle>
						<AlertDescription className="font-mono text-xs whitespace-pre-wrap">
							{error}
						</AlertDescription>
					</Alert>
				) : null}
				{missingFonts.length ? (
					<Alert>
						<TriangleAlert />
						<AlertTitle>Font not found</AlertTitle>
						<AlertDescription>
							{missingFonts.map((f) => `“${f}”`).join(', ')}{' '}
							{missingFonts.length > 1 ? 'are' : 'is'} not a Google Font or
							an uploaded/installed font, so {defaultFont} is used instead.
						</AlertDescription>
					</Alert>
				) : null}
			</CardContent>
			<div className="border-t">
				<Editor
					height={420}
					defaultLanguage="typescript"
					path="label.tsx"
					value={code}
					theme={theme === 'dark' ? 'vs-dark' : 'light'}
					options={{
						autoIndent: 'full',
						autoClosingBrackets: 'always',
						minimap: { enabled: false },
						pasteAs: { enabled: false },
						fontSize: 13,
						tabSize: 2,
						scrollBeyondLastLine: false,
						padding: { top: 12 },
					}}
					onChange={(v) => typeof v === 'string' && onChange(v)}
					wrapperProps={{
						onDropCapture: (e: React.DragEvent<HTMLDivElement>) => {
							const editor = editorRef.current;
							const file = e.dataTransfer.files[0];
							if (!editor || !file?.type.startsWith('image/')) return;
							const target = editor.getTargetAtClientPoint(e.clientX, e.clientY);
							if (!target?.range) return;
							e.preventDefault();
							e.stopPropagation();
							insertImage(file, target.range);
						},
					}}
					beforeMount={(monaco) => {
						monacoRef.current = monaco;
						const ts = monaco.languages.typescript;
						ts.typescriptDefaults.setCompilerOptions({
							jsx: ts.JsxEmit.React,
							jsxFactory: 'React.createElement',
							allowJs: true,
							target: ts.ScriptTarget.ESNext,
							moduleResolution: ts.ModuleResolutionKind.NodeJs,
							strict: true,
							allowNonTsExtensions: true,
							module: ts.ModuleKind.CommonJS,
							noEmit: true,
							typeRoots: ['node_modules/@types'],
							lib: ['DOM', 'DOM.Iterable', 'ES2022'],
						});
						ts.typescriptDefaults.addExtraLib(csstypeDecl, 'node_modules/csstype/index.d.ts');
						ts.typescriptDefaults.addExtraLib(reactGlobalDecl, 'node_modules/@types/react/global.d.ts');
						ts.typescriptDefaults.addExtraLib(reactIndexDecl, 'node_modules/@types/react/index.d.ts');
						ts.typescriptDefaults.addExtraLib(jsxRuntimeDecl, 'node_modules/@types/react/jsx-runtime.d.ts');
						ts.typescriptDefaults.addExtraLib(
							`import * as _React from 'react';
declare global {
  const React: typeof _React;
  /** Width of the label in pixels */
  const width: number;
  /** Height of the label in pixels */
  const height: number;
  /** The die-cut circles of round labels (empty for rectangular labels) */
  const cells: { cx: number; cy: number; r: number }[];
}
export {};`,
							'globals.d.ts'
						);
					}}
					onMount={(editor) => {
						editorRef.current = editor;
						// Monaco's hidden textarea has no name, which browsers flag
						editor
							.getDomNode()
							?.querySelector('textarea')
							?.setAttribute('name', 'label-code');
						editor.getContainerDomNode().addEventListener(
							'paste',
							(event) => {
								const file = event.clipboardData?.files[0] || pasteSvgAsBlob(event);
								if (!file?.type.startsWith('image/')) return;
								const pos = editor.getPosition();
								const monaco = monacoRef.current;
								if (!pos || !monaco) return;
								event.preventDefault();
								event.stopPropagation();
								insertImage(
									file,
									new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column)
								);
							},
							true
						);
					}}
				/>
				<div ref={statusBarRef} className="border-t px-3 font-mono text-xs empty:hidden" />
			</div>
		</Card>
	);
}
