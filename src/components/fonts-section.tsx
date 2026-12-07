import { HardDrive, Trash2, Upload } from 'lucide-react';
import { useRef } from 'react';
import {
	FONT_FILE_ACCEPT,
	requestLocalFonts,
	uploadFontFiles,
} from '@/components/font-picker';
import { Button } from '@/components/ui/button';
import { canUseLocalFonts, removeCustomFamily, useFontStore } from '@/lib/fonts';

export function FontsSection() {
	const { custom, local } = useFontStore();
	const fileRef = useRef<HTMLInputElement>(null);

	return (
		<div className="grid gap-3">
			<p className="text-xs text-muted-foreground">
				All Google Fonts load automatically. Upload TTF, OTF or WOFF files, or
				drop them anywhere on the page.
			</p>
			{custom.length ? (
				<ul className="grid gap-1">
					{custom.map((f) => (
						<li
							key={f.family}
							className="flex items-center gap-2 rounded-md border bg-background py-1 pr-1 pl-3 text-sm"
						>
							<span className="truncate font-medium">{f.family}</span>
							<span className="shrink-0 text-xs text-muted-foreground">
								{f.weights.join(', ')}
								{f.styles.includes('italic') ? ' + italic' : ''}
							</span>
							<Button
								variant="ghost"
								size="icon"
								className="ml-auto size-7"
								aria-label={`Remove ${f.family}`}
								onClick={() => removeCustomFamily(f.family)}
							>
								<Trash2 />
							</Button>
						</li>
					))}
				</ul>
			) : null}
			<div className="flex flex-wrap gap-2">
				<Button
					variant="outline"
					size="sm"
					onClick={() => fileRef.current?.click()}
				>
					<Upload />
					Upload font
				</Button>
				{canUseLocalFonts ? (
					<Button
						variant="outline"
						size="sm"
						disabled={!!local}
						onClick={() => requestLocalFonts()}
					>
						<HardDrive />
						{local ? `${local.length} installed fonts` : 'Use installed fonts'}
					</Button>
				) : null}
			</div>
			<input
				ref={fileRef}
				type="file"
				name="font-files"
				aria-label="Upload font files"
				accept={FONT_FILE_ACCEPT}
				multiple
				hidden
				onChange={(e) => {
					uploadFontFiles([...(e.target.files ?? [])]);
					e.target.value = '';
				}}
			/>
		</div>
	);
}
