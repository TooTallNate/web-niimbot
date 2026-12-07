import {
	Bold,
	ChevronDown,
	ChevronUp,
	Italic,
	Plus,
	Trash2,
	Underline,
} from 'lucide-react';
import { FontPicker } from '@/components/font-picker';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { line } from '@/templates/layout';
import type { TextLine } from '@/templates/types';

export function LinesEditor({
	lines,
	onChange,
}: {
	lines: TextLine[];
	onChange: (lines: TextLine[]) => void;
}) {
	const update = (id: string, patch: Partial<TextLine>) =>
		onChange(lines.map((l) => (l.id === id ? { ...l, ...patch } : l)));
	const move = (index: number, delta: number) => {
		const next = [...lines];
		const [l] = next.splice(index, 1);
		next.splice(index + delta, 0, l);
		onChange(next);
	};

	return (
		<div className="grid gap-3">
			{lines.map((l, i) => (
				<div
					key={l.id}
					className="grid gap-2 rounded-lg border bg-muted/30 p-2"
				>
					<div className="flex items-center gap-1">
						<Input
							value={l.text}
							placeholder={`Line ${i + 1}`}
							name={`line-${i + 1}-text`}
							aria-label={`Line ${i + 1} text`}
							onChange={(e) => update(l.id, { text: e.target.value })}
							className="bg-background"
							style={{
								fontWeight: l.bold ? 700 : undefined,
								fontStyle: l.italic ? 'italic' : undefined,
								textDecoration: l.underline ? 'underline' : undefined,
							}}
						/>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Move line up"
							disabled={i === 0}
							onClick={() => move(i, -1)}
						>
							<ChevronUp />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Move line down"
							disabled={i === lines.length - 1}
							onClick={() => move(i, 1)}
						>
							<ChevronDown />
						</Button>
						<Button
							variant="ghost"
							size="icon"
							aria-label="Remove line"
							onClick={() =>
								onChange(lines.filter((x) => x.id !== l.id))
							}
						>
							<Trash2 />
						</Button>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<ToggleGroup
							type="multiple"
							variant="outline"
							size="sm"
							className="bg-background"
							value={[
								l.bold && 'bold',
								l.italic && 'italic',
								l.underline && 'underline',
							].filter((v): v is string => !!v)}
							onValueChange={(v) =>
								update(l.id, {
									bold: v.includes('bold'),
									italic: v.includes('italic'),
									underline: v.includes('underline'),
								})
							}
						>
							<ToggleGroupItem value="bold" aria-label="Bold">
								<Bold />
							</ToggleGroupItem>
							<ToggleGroupItem value="italic" aria-label="Italic">
								<Italic />
							</ToggleGroupItem>
							<ToggleGroupItem value="underline" aria-label="Underline">
								<Underline />
							</ToggleGroupItem>
						</ToggleGroup>
						<div className="relative w-20">
							<Input
								type="number"
								min={4}
								max={200}
								value={l.size}
								name={`line-${i + 1}-size`}
								aria-label={`Line ${i + 1} font size`}
								className="h-8 bg-background pr-7"
								onChange={(e) =>
									update(l.id, {
										size: Math.max(1, Number(e.target.value) || 1),
									})
								}
							/>
							<span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-xs text-muted-foreground">
								px
							</span>
						</div>
						<div className="min-w-32 flex-1">
							<FontPicker
								size="sm"
								value={l.font}
								inheritLabel="Label font"
								aria-label={`Line ${i + 1} font`}
								className="bg-background"
								onChange={(font) => update(l.id, { font })}
							/>
						</div>
					</div>
				</div>
			))}
			<Button
				variant="outline"
				size="sm"
				className="justify-self-start"
				onClick={() =>
					onChange([
						...lines,
						line('', { size: lines.at(-1)?.size ?? 14 }),
					])
				}
			>
				<Plus />
				Add line
			</Button>
		</div>
	);
}
