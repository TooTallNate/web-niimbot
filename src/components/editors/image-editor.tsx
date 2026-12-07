import { ImageIcon, QrCode, Shapes, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Field, GroupField, SliderField } from '@/components/fields';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { blobToDataURL, blobToImageDimensions } from '@/lib/util';
import { cn } from '@/lib/utils';
import { ICONS } from '@/templates/icons';
import type { ImageValue, LayoutOptions } from '@/templates/types';

type Kind = 'none' | ImageValue['kind'];

export async function fileToImageValue(file: Blob): Promise<ImageValue> {
	const [src, dims] = await Promise.all([
		blobToDataURL(file),
		blobToImageDimensions(file),
	]);
	return { kind: 'upload', src, width: dims.width, height: dims.height };
}

export function ImageEditor({
	image,
	options,
	onChange,
}: {
	image: ImageValue | null;
	options: LayoutOptions;
	onChange: (image: ImageValue | null, options?: Partial<LayoutOptions>) => void;
}) {
	const fileRef = useRef<HTMLInputElement>(null);
	const [dragging, setDragging] = useState(false);
	// Remember the previous value of each kind when switching between them
	const [stash, setStash] = useState<Partial<Record<Kind, ImageValue>>>({});
	const kind: Kind = image?.kind ?? 'none';

	const setKind = (k: Kind) => {
		if (!k || k === kind) return;
		const nextStash = image ? { ...stash, [image.kind]: image } : stash;
		setStash(nextStash);
		if (k === 'none') return onChange(null);
		const prev = nextStash[k];
		if (prev) return onChange(prev);
		if (k === 'icon') return onChange({ kind: 'icon', name: 'House', strokeWidth: 2 });
		if (k === 'qr') return onChange({ kind: 'qr', text: 'https://example.com' });
		fileRef.current?.click();
	};

	const handleFile = async (file: Blob | undefined | null) => {
		if (!file?.type.startsWith('image/')) return;
		try {
			onChange(await fileToImageValue(file));
		} catch (err) {
			toast.error('Could not load image', {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	};

	return (
		<div className="grid gap-4">
			<ToggleGroup
				type="single"
				variant="outline"
				value={kind}
				onValueChange={(v) => setKind(v as Kind)}
				className="w-full"
			>
				<ToggleGroupItem value="none" className="flex-1">
					<X />
					None
				</ToggleGroupItem>
				<ToggleGroupItem value="upload" className="flex-1">
					<ImageIcon />
					Image
				</ToggleGroupItem>
				<ToggleGroupItem value="icon" className="flex-1">
					<Shapes />
					Icon
				</ToggleGroupItem>
				<ToggleGroupItem value="qr" className="flex-1">
					<QrCode />
					QR
				</ToggleGroupItem>
			</ToggleGroup>

			<input
				ref={fileRef}
				type="file"
				name="image"
				accept="image/*"
				hidden
				onChange={(e) => {
					handleFile(e.target.files?.[0]);
					e.target.value = '';
				}}
			/>

			{image?.kind === 'upload' ? (
				<button
					type="button"
					className={cn(
						'flex items-center gap-3 rounded-lg border border-dashed p-3 text-left text-sm transition-colors hover:bg-muted/50',
						dragging && 'border-primary bg-muted'
					)}
					onClick={() => fileRef.current?.click()}
					onPaste={(e) => handleFile(e.clipboardData.files[0])}
					onDragOver={(e) => {
						e.preventDefault();
						setDragging(true);
					}}
					onDragLeave={() => setDragging(false)}
					onDrop={(e) => {
						e.preventDefault();
						e.stopPropagation();
						setDragging(false);
						handleFile(e.dataTransfer.files[0]);
					}}
				>
					<img
						src={image.src}
						alt=""
						className="size-14 shrink-0 rounded bg-white object-contain p-1"
					/>
					<span className="grid gap-0.5">
						<span className="inline-flex items-center gap-1.5 font-medium">
							<Upload className="size-4" />
							Replace image
						</span>
						<span className="text-xs text-muted-foreground">
							Click, drop, or paste an image. It will be converted
							to black and white when printed.
						</span>
					</span>
				</button>
			) : null}

			{image?.kind === 'icon' ? (
				<div className="grid gap-4">
					<div className="grid grid-cols-8 gap-1">
						{Object.entries(ICONS).map(([name, Icon]) => (
							<Button
								key={name}
								variant={image.name === name ? 'default' : 'ghost'}
								size="icon"
								aria-label={name}
								title={name}
								onClick={() => onChange({ ...image, name })}
							>
								<Icon />
							</Button>
						))}
					</div>
					<SliderField
						label="Stroke width"
						value={image.strokeWidth}
						min={0.5}
						max={3.5}
						step={0.25}
						onChange={(strokeWidth) => onChange({ ...image, strokeWidth })}
					/>
				</div>
			) : null}

			{image?.kind === 'qr' ? (
				<Field label="QR code content">
					{(id) => (
						<Input
							id={id}
							value={image.text}
							placeholder="https://example.com"
							onChange={(e) => onChange({ ...image, text: e.target.value })}
						/>
					)}
				</Field>
			) : null}

			{image ? (
				<ImagePlacementControls
					options={options}
					onChange={(o) => onChange(image, o)}
				/>
			) : null}
		</div>
	);
}

export function ImagePlacementControls({
	options,
	onChange,
}: {
	options: LayoutOptions;
	onChange: (options: Partial<LayoutOptions>) => void;
}) {
	return (
		<div className="grid gap-4 sm:grid-cols-2">
			<SliderField
				label="Size"
				value={options.imageSize}
				min={20}
				max={100}
				unit="%"
				onChange={(imageSize) => onChange({ imageSize })}
			/>
			<SliderField
				label="Space between image and text"
				value={options.gap}
				min={0}
				max={60}
				unit="px"
				onChange={(gap) => onChange({ gap })}
			/>
			<GroupField label="Image side">
				{(labelId) => (
					<ToggleGroup
						aria-labelledby={labelId}
						type="single"
						variant="outline"
						size="sm"
						value={options.imageSide}
						onValueChange={(v) =>
							v && onChange({ imageSide: v as LayoutOptions['imageSide'] })
						}
						className="w-full"
					>
						<ToggleGroupItem value="left" className="flex-1">
							Left
						</ToggleGroupItem>
						<ToggleGroupItem value="right" className="flex-1">
							Right
						</ToggleGroupItem>
					</ToggleGroup>
				)}
			</GroupField>
		</div>
	);
}
