import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { drawShapedPreview, labelCells, previewDimensions } from '@/lib/label-shape';
import { ditheredImageData } from '@/lib/print';
import { cn } from '@/lib/utils';
import type { LabelSize } from '@/templates/types';

export type PreviewMode = 'print' | 'original';

export function LabelPreview({
	source,
	version,
	dither,
	mode,
	onModeChange,
	highlightColumn,
	rendering,
	size,
}: {
	size: LabelSize;
	source: HTMLCanvasElement | null;
	version: number;
	dither: (image: ImageData) => void;
	mode: PreviewMode;
	onModeChange: (mode: PreviewMode) => void;
	highlightColumn?: number;
	rendering: boolean;
}) {
	const ref = useRef<HTMLCanvasElement>(null);
	const width = source?.width || 1;
	const height = source?.height || 1;
	const shaped = !!labelCells(size);
	const display = shaped ? previewDimensions(size) : { width, height };

	useEffect(() => {
		const target = ref.current;
		if (!target || !source || version === 0) return;
		let image: CanvasImageSource = source;
		if (mode === 'print') {
			const data = ditheredImageData(source, dither);
			if (!data) return;
			const tmp = document.createElement('canvas');
			tmp.width = data.width;
			tmp.height = data.height;
			tmp.getContext('2d')?.putImageData(data, 0, 0);
			image = tmp;
		}
		if (labelCells(size)) {
			drawShapedPreview(target, image, size, highlightColumn);
			return;
		}
		target.width = source.width;
		target.height = source.height;
		const ctx = target.getContext('2d');
		if (!ctx) return;
		ctx.drawImage(image, 0, 0);
		if (typeof highlightColumn === 'number') {
			ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
			ctx.fillRect(highlightColumn, 0, target.width - highlightColumn, target.height);
			ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
			ctx.fillRect(highlightColumn, 0, 1, target.height);
		}
	}, [source, version, dither, mode, highlightColumn, size]);

	return (
		<div className="grid gap-2">
			<div className="flex items-center justify-between gap-2">
				<ToggleGroup
					type="single"
					variant="outline"
					size="sm"
					value={mode}
					onValueChange={(v) => v && onModeChange(v as PreviewMode)}
					className="bg-background"
				>
					<ToggleGroupItem value="print" className="h-7 px-2.5 text-xs">
						Print preview
					</ToggleGroupItem>
					<ToggleGroupItem value="original" className="h-7 px-2.5 text-xs">
						Original
					</ToggleGroupItem>
				</ToggleGroup>
				<span className="inline-flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
					{rendering ? <Loader2 className="size-3.5 animate-spin" /> : null}
					{width} × {height} px
				</span>
			</div>
			<div className="flex justify-center rounded-lg border bg-[repeating-linear-gradient(45deg,var(--muted),var(--muted)_6px,var(--background)_6px,var(--background)_12px)] p-3">
				<canvas
					ref={ref}
					className={cn(
						'w-full',
						shaped
							? 'drop-shadow-md'
							: 'rounded-sm bg-white shadow-md ring-1 ring-black/10',
						mode === 'print' && '[image-rendering:pixelated]'
					)}
					style={{
						maxWidth: display.width * 2,
						aspectRatio: `${display.width} / ${display.height}`,
					}}
				/>
			</div>
		</div>
	);
}
