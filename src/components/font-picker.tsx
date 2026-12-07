import { Check, ChevronsUpDown, HardDrive, Loader2, Upload } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandSeparator,
} from '@/components/ui/command';
import {
	Popover,
	PopoverContent,
	PopoverTrigger,
} from '@/components/ui/popover';
import {
	addCustomFont,
	canUseLocalFonts,
	type FontFamily,
	getAllFamilies,
	loadCatalog,
	loadLocalFonts,
	POPULAR_FONTS,
	useFontStore,
} from '@/lib/fonts';
import { cn } from '@/lib/utils';

const MAX_RESULTS = 80;

export const FONT_FILE_ACCEPT = '.ttf,.otf,.woff,.ttc';

export async function uploadFontFiles(files: Iterable<File>) {
	const added: string[] = [];
	for (const file of files) {
		try {
			added.push(await addCustomFont(file));
		} catch (err) {
			toast.error(`Could not add ${file.name}`, {
				description: err instanceof Error ? err.message : String(err),
			});
		}
	}
	if (added.length) {
		toast.success(
			`Added font${added.length > 1 ? 's' : ''}: ${[...new Set(added)].join(', ')}`
		);
	}
	return added;
}

export async function requestLocalFonts() {
	try {
		await loadLocalFonts();
	} catch (err) {
		toast.error('Could not access installed fonts', {
			description: err instanceof Error ? err.message : String(err),
		});
	}
}

export function FontPicker({
	id,
	value,
	onChange,
	inheritLabel,
	className,
	size = 'default',
	'aria-label': ariaLabel,
}: {
	'aria-label'?: string;
	id?: string;
	value: string | undefined;
	onChange: (family: string | undefined) => void;
	/** When set, an option to clear the font (inherit) is shown */
	inheritLabel?: string;
	className?: string;
	size?: 'default' | 'sm';
}) {
	const [open, setOpen] = useState(false);
	const [search, setSearch] = useState('');
	const store = useFontStore();
	const fileRef = useRef<HTMLInputElement>(null);

	const groups = useMemo(() => {
		const all = getAllFamilies(store);
		const q = search.trim().toLowerCase();
		const matches = (f: FontFamily) =>
			!q || f.family.toLowerCase().includes(q);
		const byName = new Map(all.map((f) => [f.family, f]));
		const popular = POPULAR_FONTS.map((n) => byName.get(n)).filter(
			(f): f is FontFamily => !!f && matches(f)
		);
		const popularSet = new Set(popular.map((f) => f.family));
		const custom = store.custom.filter(matches);
		const local = (store.local ?? []).filter(matches).slice(0, MAX_RESULTS);
		const google = q
			? (store.catalog ?? [])
					.filter((f) => matches(f) && !popularSet.has(f.family))
					.sort(
						(a, b) =>
							Number(b.family.toLowerCase().startsWith(q)) -
							Number(a.family.toLowerCase().startsWith(q))
					)
					.slice(0, MAX_RESULTS)
			: (store.catalog ?? [])
					.filter((f) => !popularSet.has(f.family))
					.slice(0, MAX_RESULTS);
		return { popular, custom, local, google };
	}, [store, search]);

	const item = (f: FontFamily) => (
		<CommandItem
			key={`${f.source}:${f.family}`}
			value={`${f.source}:${f.family}`}
			onSelect={() => {
				onChange(f.family);
				setOpen(false);
			}}
		>
			<Check
				className={cn(
					'size-4',
					value === f.family ? 'opacity-100' : 'opacity-0'
				)}
			/>
			<span className="truncate">{f.family}</span>
			{f.category ? (
				<span className="ml-auto text-xs text-muted-foreground">
					{f.category}
				</span>
			) : null}
		</CommandItem>
	);

	return (
		<Popover
			open={open}
			onOpenChange={(o) => {
				setOpen(o);
				if (o) loadCatalog().catch(() => {});
			}}
		>
			<PopoverTrigger asChild>
				<Button
					id={id}
					variant="outline"
					role="combobox"
					aria-expanded={open}
					aria-label={ariaLabel ? `${ariaLabel}: ${value ?? inheritLabel ?? 'none'}` : undefined}
					size={size}
					className={cn('w-full justify-between font-normal', className)}
				>
					<span className="truncate">
						{value ?? (
							<span className="text-muted-foreground">
								{inheritLabel ?? 'Select font'}
							</span>
						)}
					</span>
					<ChevronsUpDown className="opacity-50" />
				</Button>
			</PopoverTrigger>
			<PopoverContent className="w-72 p-0" align="start">
				<Command shouldFilter={false}>
					<CommandInput
						placeholder="Search fonts…"
						value={search}
						onValueChange={setSearch}
					/>
					<CommandList className="max-h-80">
						<CommandEmpty>
							{store.catalog || store.catalogError ? (
								'No fonts found.'
							) : (
								<span className="inline-flex items-center gap-2">
									<Loader2 className="size-4 animate-spin" />
									Loading fonts…
								</span>
							)}
						</CommandEmpty>
						{inheritLabel && !search ? (
							<CommandGroup>
								<CommandItem
									value="__inherit"
									onSelect={() => {
										onChange(undefined);
										setOpen(false);
									}}
								>
									<Check
										className={cn(
											'size-4',
											value === undefined
												? 'opacity-100'
												: 'opacity-0'
										)}
									/>
									{inheritLabel}
								</CommandItem>
							</CommandGroup>
						) : null}
						{groups.custom.length ? (
							<CommandGroup heading="Uploaded">
								{groups.custom.map(item)}
							</CommandGroup>
						) : null}
						{groups.popular.length ? (
							<CommandGroup heading="Popular">
								{groups.popular.map(item)}
							</CommandGroup>
						) : null}
						{groups.google.length ? (
							<CommandGroup
								heading={
									search ? 'Google Fonts' : 'More Google Fonts'
								}
							>
								{groups.google.map(item)}
							</CommandGroup>
						) : null}
						{groups.local.length ? (
							<CommandGroup heading="Installed">
								{groups.local.map(item)}
							</CommandGroup>
						) : null}
						{store.catalogError ? (
							<div className="px-3 py-2 text-xs text-destructive">
								{store.catalogError}
							</div>
						) : null}
						<CommandSeparator />
						<CommandGroup>
							<CommandItem
								value="__upload"
								onSelect={() => fileRef.current?.click()}
							>
								<Upload className="size-4" />
								Upload font file…
							</CommandItem>
							{canUseLocalFonts && !store.local ? (
								<CommandItem
									value="__local"
									onSelect={() => requestLocalFonts()}
								>
									<HardDrive className="size-4" />
									Use installed fonts…
								</CommandItem>
							) : null}
						</CommandGroup>
					</CommandList>
				</Command>
				<input
					ref={fileRef}
					type="file"
					name="font-file"
					aria-label="Upload font files"
					accept={FONT_FILE_ACCEPT}
					multiple
					hidden
					onChange={async (e) => {
						const files = [...(e.target.files ?? [])];
						e.target.value = '';
						const added = await uploadFontFiles(files);
						if (added[0]) {
							onChange(added[0]);
							setOpen(false);
						}
					}}
				/>
			</PopoverContent>
		</Popover>
	);
}

