import type { FontStyle } from './fonts';

export interface FontMetadata {
	family: string;
	weight: number;
	style: FontStyle;
}

interface TableRecord {
	tag: string;
	offset: number;
	length: number;
	compLength: number;
}

const tagAt = (view: DataView, offset: number) =>
	String.fromCharCode(
		view.getUint8(offset),
		view.getUint8(offset + 1),
		view.getUint8(offset + 2),
		view.getUint8(offset + 3)
	);

export function fontSignature(data: ArrayBuffer): string {
	return data.byteLength < 4 ? '' : tagAt(new DataView(data), 0);
}

function isSfnt(sig: string) {
	return sig === '\0\x01\0\0' || sig === 'OTTO' || sig === 'true';
}

function sfntTables(view: DataView, base = 0): TableRecord[] {
	const numTables = view.getUint16(base + 4);
	const tables: TableRecord[] = [];
	for (let i = 0; i < numTables; i++) {
		const r = base + 12 + i * 16;
		const length = view.getUint32(r + 12);
		tables.push({
			tag: tagAt(view, r),
			offset: view.getUint32(r + 8),
			length,
			compLength: length,
		});
	}
	return tables;
}

function woffTables(view: DataView): TableRecord[] {
	const numTables = view.getUint16(12);
	const tables: TableRecord[] = [];
	for (let i = 0; i < numTables; i++) {
		const r = 44 + i * 20;
		tables.push({
			tag: tagAt(view, r),
			offset: view.getUint32(r + 4),
			compLength: view.getUint32(r + 8),
			length: view.getUint32(r + 12),
		});
	}
	return tables;
}

async function tableData(
	data: ArrayBuffer,
	table: TableRecord
): Promise<DataView> {
	const raw = new Uint8Array(data, table.offset, table.compLength);
	if (table.compLength >= table.length) return new DataView(raw.slice().buffer);
	// WOFF tables are zlib-compressed
	const stream = new Blob([raw.slice()])
		.stream()
		.pipeThrough(new DecompressionStream('deflate'));
	return new DataView(await new Response(stream).arrayBuffer());
}

function decodeName(
	view: DataView,
	offset: number,
	length: number,
	platformID: number
) {
	if (platformID === 0 || platformID === 3) {
		let s = '';
		for (let i = 0; i < length; i += 2) {
			s += String.fromCharCode(view.getUint16(offset + i));
		}
		return s;
	}
	let s = '';
	for (let i = 0; i < length; i++) {
		s += String.fromCharCode(view.getUint8(offset + i));
	}
	return s;
}

function readNames(name: DataView): Map<number, string> {
	const count = name.getUint16(2);
	const stringOffset = name.getUint16(4);
	const names = new Map<number, string>();
	const priority = new Map<number, number>();
	for (let i = 0; i < count; i++) {
		const r = 6 + i * 12;
		const platformID = name.getUint16(r);
		const languageID = name.getUint16(r + 4);
		const nameID = name.getUint16(r + 6);
		const length = name.getUint16(r + 8);
		const offset = name.getUint16(r + 10);
		// Prefer Windows English names, then Unicode, then Mac
		const p =
			platformID === 3 && languageID === 0x409
				? 3
				: platformID === 3 || platformID === 0
					? 2
					: 1;
		if ((priority.get(nameID) ?? 0) >= p) continue;
		priority.set(nameID, p);
		names.set(
			nameID,
			decodeName(name, stringOffset + offset, length, platformID)
		);
	}
	return names;
}

const WEIGHT_NAMES: [RegExp, number][] = [
	[/thin|hairline/i, 100],
	[/extra\s*light|ultra\s*light/i, 200],
	[/light/i, 300],
	[/medium/i, 500],
	[/semi\s*bold|demi\s*bold/i, 600],
	[/extra\s*bold|ultra\s*bold/i, 800],
	[/black|heavy/i, 900],
	[/bold/i, 700],
];

export function weightFromName(name: string): number {
	for (const [re, w] of WEIGHT_NAMES) if (re.test(name)) return w;
	return 400;
}

export function styleFromName(name: string): FontStyle {
	return /italic|oblique/i.test(name) ? 'italic' : 'normal';
}

function fromFileName(fileName: string): FontMetadata {
	const base = fileName.replace(/\.[^.]+$/, '');
	const [family, variant = ''] = base.split(/[-_](?=[^-_]*$)/);
	return {
		family: (family || base).replace(/([a-z])([A-Z])/g, '$1 $2').trim(),
		weight: weightFromName(variant),
		style: styleFromName(variant),
	};
}

/**
 * Reads the family name, weight and style out of a TTF / OTF / WOFF file,
 * falling back to guessing from the file name.
 */
export async function parseFontMetadata(
	data: ArrayBuffer,
	fileName: string
): Promise<FontMetadata> {
	const sig = fontSignature(data);
	if (sig === 'wOF2') {
		throw new Error(
			'WOFF2 fonts are not supported. Please use a TTF, OTF or WOFF file.'
		);
	}
	const fallback = fromFileName(fileName);
	try {
		const view = new DataView(data);
		let tables: TableRecord[];
		if (isSfnt(sig)) tables = sfntTables(view);
		else if (sig === 'wOFF') tables = woffTables(view);
		else if (sig === 'ttcf') tables = sfntTables(view, view.getUint32(12));
		else return fallback;

		const nameTable = tables.find((t) => t.tag === 'name');
		const os2Table = tables.find((t) => t.tag === 'OS/2');
		let family = fallback.family;
		let subfamily = '';
		if (nameTable) {
			const names = readNames(await tableData(data, nameTable));
			family = names.get(16) || names.get(1) || family;
			subfamily = names.get(17) || names.get(2) || '';
		}
		let weight = weightFromName(subfamily);
		let style = styleFromName(subfamily);
		if (os2Table) {
			const os2 = await tableData(data, os2Table);
			const w = os2.getUint16(4);
			if (w >= 1 && w <= 1000) {
				weight = Math.min(900, Math.max(100, Math.round(w / 100) * 100));
			}
			if (os2.getUint16(62) & 1) style = 'italic';
		}
		return { family: family.trim(), weight, style };
	} catch (err) {
		console.warn(`Failed to parse font metadata for ${fileName}`, err);
		return fallback;
	}
}

/**
 * Extracts a single font out of a TrueType Collection (`.ttc`), which satori
 * can't read. Picks the face with the given PostScript name (or the first).
 */
export async function extractFromCollection(
	data: ArrayBuffer,
	postscriptName?: string
): Promise<ArrayBuffer> {
	if (fontSignature(data) !== 'ttcf') return data;
	const view = new DataView(data);
	const numFonts = view.getUint32(8);
	let chosen = view.getUint32(12);
	if (postscriptName) {
		for (let i = 0; i < numFonts; i++) {
			const base = view.getUint32(12 + i * 4);
			const nameTable = sfntTables(view, base).find(
				(t) => t.tag === 'name'
			);
			if (!nameTable) continue;
			const names = readNames(await tableData(data, nameTable));
			if (names.get(6) === postscriptName) {
				chosen = base;
				break;
			}
		}
	}

	const tables = sfntTables(view, chosen);
	const headerSize = 12 + tables.length * 16;
	const pad = (n: number) => (n + 3) & ~3;
	const total = tables.reduce((sum, t) => sum + pad(t.length), headerSize);
	const out = new Uint8Array(total);
	const outView = new DataView(out.buffer);
	out.set(new Uint8Array(data, chosen, 12), 0);
	let offset = headerSize;
	tables.forEach((t, i) => {
		const src = chosen + 12 + i * 16;
		out.set(new Uint8Array(data, src, 16), 12 + i * 16);
		outView.setUint32(12 + i * 16 + 8, offset);
		out.set(new Uint8Array(data, t.offset, t.length), offset);
		offset += pad(t.length);
	});
	return out.buffer;
}
