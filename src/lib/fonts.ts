import { useSyncExternalStore } from 'react';
import geistBoldUrl from '@/assets/Geist-Bold.ttf?url';
import geistRegularUrl from '@/assets/Geist-Regular.ttf?url';
import {
	extractFromCollection,
	parseFontMetadata,
	styleFromName,
	weightFromName,
} from './font-metadata';
import { idbDelete, idbGetAll, idbPut } from './idb';

export type FontStyle = 'normal' | 'italic';

export type FontSource = 'bundled' | 'google' | 'custom' | 'local';

export interface FontFamily {
	family: string;
	id: string;
	source: FontSource;
	category?: string;
	weights: number[];
	styles: FontStyle[];
	subset?: string;
}

export interface FontRequest {
	family: string;
	weight: number;
	style: FontStyle;
}

export interface SatoriFont {
	name: string;
	data: ArrayBuffer;
	weight: number;
	style: FontStyle;
}

interface CustomFontRecord {
	id: string;
	family: string;
	weight: number;
	style: FontStyle;
	fileName: string;
	data: ArrayBuffer;
}

export const DEFAULT_FONT = 'Geist';

const GENERIC_FAMILIES = new Set([
	'serif',
	'sans-serif',
	'monospace',
	'cursive',
	'fantasy',
	'system-ui',
	'ui-sans-serif',
	'ui-serif',
	'ui-monospace',
	'inherit',
	'initial',
]);

const BUNDLED: FontFamily[] = [
	{
		family: 'Geist',
		id: 'geist-bundled',
		source: 'bundled',
		category: 'sans-serif',
		weights: [400, 700],
		styles: ['normal'],
	},
];

const BUNDLED_URLS: Record<string, string> = {
	'Geist:400:normal': geistRegularUrl,
	'Geist:700:normal': geistBoldUrl,
};

/**
 * Fonts which are shown at the top of font pickers.
 */
export const POPULAR_FONTS = [
	'Geist',
	'Inter',
	'Roboto',
	'Open Sans',
	'Lato',
	'Montserrat',
	'Poppins',
	'Oswald',
	'Raleway',
	'Merriweather',
	'Playfair Display',
	'Lora',
	'EB Garamond',
	'Libre Baskerville',
	'Roboto Slab',
	'Roboto Mono',
	'JetBrains Mono',
	'Bebas Neue',
	'Anton',
	'Archivo Black',
	'Pacifico',
	'Dancing Script',
	'Great Vibes',
	'Caveat',
	'Permanent Marker',
	'Press Start 2P',
];

// ---------------------------------------------------------------------------
// Store (subscribable so React components re-render when fonts change)
// ---------------------------------------------------------------------------

interface FontStoreState {
	catalog: FontFamily[] | null;
	catalogError: string | null;
	custom: FontFamily[];
	local: FontFamily[] | null;
}

let state: FontStoreState = {
	catalog: null,
	catalogError: null,
	custom: [],
	local: null,
};
const listeners = new Set<() => void>();

function setState(patch: Partial<FontStoreState>) {
	state = { ...state, ...patch };
	for (const l of listeners) l();
}

function subscribe(listener: () => void) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function useFontStore() {
	return useSyncExternalStore(subscribe, () => state);
}

// ---------------------------------------------------------------------------
// Catalog (all Google Fonts, via Fontsource which serves satori-compatible WOFF)
// ---------------------------------------------------------------------------

interface FontsourceEntry {
	id: string;
	family: string;
	weights: number[];
	styles: FontStyle[];
	defSubset: string;
	subsets: string[];
	category: string;
	type: string;
}

let catalogPromise: Promise<FontFamily[]> | null = null;

export function loadCatalog(): Promise<FontFamily[]> {
	if (!catalogPromise) {
		catalogPromise = (async () => {
			const res = await fetch('https://api.fontsource.org/v1/fonts');
			if (!res.ok) {
				throw new Error(`Failed to load font list (${res.status})`);
			}
			const entries: FontsourceEntry[] = await res.json();
			const catalog = entries
				// Icon fonts are not useful for text
				.filter((e) => e.category !== 'icons')
				.map(
					(e): FontFamily => ({
						family: e.family,
						id: e.id,
						source: 'google',
						category: e.category,
						weights: e.weights,
						styles: e.styles,
						subset: e.subsets.includes('latin')
							? 'latin'
							: e.defSubset,
					})
				);
			setState({ catalog, catalogError: null });
			return catalog;
		})();
		catalogPromise.catch((err: unknown) => {
			catalogPromise = null;
			setState({
				catalogError: err instanceof Error ? err.message : String(err),
			});
		});
	}
	return catalogPromise;
}

export function getAllFamilies(s: FontStoreState = state): FontFamily[] {
	return [...BUNDLED, ...s.custom, ...(s.catalog ?? []), ...(s.local ?? [])];
}

function normalizeName(name: string) {
	return name.trim().replace(/^['"]|['"]$/g, '').toLowerCase();
}

/**
 * Splits a CSS `font-family` list into individual family names.
 */
export function parseFontFamilyList(value: string): string[] {
	return value
		.split(',')
		.map((f) => f.trim().replace(/^['"]|['"]$/g, ''))
		.filter(Boolean);
}

/**
 * Finds a font family by name. Loads the catalog if the name is not a
 * bundled or custom font.
 */
export async function resolveFamily(
	name: string
): Promise<FontFamily | undefined> {
	const n = normalizeName(name);
	if (GENERIC_FAMILIES.has(n)) return undefined;
	const local = [...BUNDLED, ...state.custom].find(
		(f) => f.family.toLowerCase() === n
	);
	if (local) return local;
	let found: FontFamily | undefined;
	try {
		const catalog = await loadCatalog();
		found = catalog.find((f) => f.family.toLowerCase() === n);
	} catch {
		// Fall through to installed fonts
	}
	return found ?? state.local?.find((f) => f.family.toLowerCase() === n);
}

export function isGenericFamily(name: string) {
	return GENERIC_FAMILIES.has(normalizeName(name));
}

function nearestWeight(available: number[], wanted: number) {
	if (available.length === 0) return 400;
	return available.reduce((best, w) =>
		Math.abs(w - wanted) < Math.abs(best - wanted) ? w : best
	);
}

// ---------------------------------------------------------------------------
// Loading font data
// ---------------------------------------------------------------------------

const dataCache = new Map<string, Promise<ArrayBuffer>>();
const customData = new Map<string, ArrayBuffer>();

async function fetchArrayBuffer(url: string) {
	const res = await fetch(url);
	if (!res.ok) throw new Error(`Failed to fetch font: ${url}`);
	return res.arrayBuffer();
}

function loadVariantData(
	f: FontFamily,
	weight: number,
	style: FontStyle
): Promise<ArrayBuffer> {
	const key = `${f.source}:${f.id}:${weight}:${style}`;
	let p = dataCache.get(key);
	if (!p) {
		if (f.source === 'bundled') {
			p = fetchArrayBuffer(BUNDLED_URLS[`${f.family}:${weight}:${style}`]);
		} else if (f.source === 'local') {
			p = loadLocalFace(f.family, weight, style);
		} else if (f.source === 'custom') {
			const data = customData.get(`${f.family}:${weight}:${style}`);
			p = data
				? Promise.resolve(data)
				: Promise.reject(new Error(`Missing font data for ${key}`));
		} else {
			p = fetchArrayBuffer(
				`https://cdn.jsdelivr.net/fontsource/fonts/${f.id}@latest/${f.subset ?? 'latin'}-${weight}-${style}.woff`
			);
		}
		dataCache.set(key, p);
		p.catch(() => dataCache.delete(key));
	}
	return p;
}

/**
 * Picks the closest available variant of a family for the requested
 * weight and style, and loads its data.
 */
export async function loadFont(req: FontRequest): Promise<SatoriFont | null> {
	const family = await resolveFamily(req.family);
	if (!family) return null;
	const style: FontStyle = family.styles.includes(req.style)
		? req.style
		: 'normal';
	const weightsForStyle =
		family.source === 'custom'
			? family.weights.filter((w) =>
					customData.has(`${family.family}:${w}:${style}`)
				)
			: family.weights;
	const weight = nearestWeight(
		weightsForStyle.length ? weightsForStyle : family.weights,
		req.weight
	);
	const data = await loadVariantData(family, weight, style);
	const font: SatoriFont = { name: family.family, data, weight, style };
	await registerFontFace(font);
	return font;
}

export interface EnsureFontsResult {
	fonts: SatoriFont[];
	missing: string[];
}

/**
 * Loads all the fonts needed for a render. The default font is always placed
 * first, since satori uses the first font as the fallback.
 */
export async function ensureFonts(
	requests: FontRequest[],
	defaultFamily: string = DEFAULT_FONT
): Promise<EnsureFontsResult> {
	const unique = new Map<string, FontRequest>();
	for (const r of [
		{ family: defaultFamily, weight: 400, style: 'normal' as const },
		...requests,
	]) {
		unique.set(`${normalizeName(r.family)}:${r.weight}:${r.style}`, r);
	}

	const missing = new Set<string>();
	const results = await Promise.all(
		[...unique.values()].map(async (r) => {
			try {
				const font = await loadFont(r);
				if (!font) missing.add(r.family);
				return font;
			} catch (err) {
				console.error(err);
				missing.add(r.family);
				return null;
			}
		})
	);

	const seen = new Set<string>();
	const fonts: SatoriFont[] = [];
	for (const f of results) {
		if (!f) continue;
		const key = `${f.name}:${f.weight}:${f.style}`;
		if (seen.has(key)) continue;
		seen.add(key);
		fonts.push(f);
	}

	// Satori uses the first font as the fallback, so make sure the default
	// font comes first
	const def = normalizeName(defaultFamily);
	fonts.sort(
		(a, b) =>
			Number(normalizeName(b.name) === def) -
			Number(normalizeName(a.name) === def)
	);

	if (fonts.length === 0) {
		// Always have something to render with
		const geist = await loadFont({
			family: DEFAULT_FONT,
			weight: 400,
			style: 'normal',
		});
		if (geist) fonts.push(geist);
	}

	return { fonts, missing: [...missing] };
}

// ---------------------------------------------------------------------------
// Text measurement (fonts are registered with the browser so that canvas
// `measureText()` uses the exact same font files as satori)
// ---------------------------------------------------------------------------

const registeredFaces = new Map<string, Promise<void>>();

function faceName(family: string) {
	return `__label_${family.replace(/[^a-z0-9]/gi, '_')}`;
}

function registerFontFace(font: SatoriFont): Promise<void> {
	const key = `${font.name}:${font.weight}:${font.style}`;
	let p = registeredFaces.get(key);
	if (!p) {
		const face = new FontFace(faceName(font.name), font.data, {
			weight: String(font.weight),
			style: font.style,
		});
		p = face.load().then(
			(f) => {
				document.fonts.add(f);
			},
			(err) => {
				console.error(`Failed to register font face ${key}`, err);
			}
		);
		registeredFaces.set(key, p);
	}
	return p;
}

let measureCtx: CanvasRenderingContext2D | null = null;

export interface MeasureOptions {
	family: string;
	weight: number;
	style: FontStyle;
	size: number;
}

export function measureText(text: string, opts: MeasureOptions): number {
	if (!measureCtx) {
		measureCtx = document.createElement('canvas').getContext('2d');
	}
	if (!measureCtx) return text.length * opts.size * 0.6;
	measureCtx.font = `${opts.style} ${opts.weight} ${opts.size}px "${faceName(opts.family)}", "${faceName(DEFAULT_FONT)}"`;
	return measureCtx.measureText(text).width;
}

// ---------------------------------------------------------------------------
// Custom (user uploaded) fonts, persisted to IndexedDB
// ---------------------------------------------------------------------------

const STORE = 'fonts';

function rebuildCustomFamilies(records: CustomFontRecord[]) {
	const byFamily = new Map<string, FontFamily>();
	customData.clear();
	for (const r of records) {
		customData.set(`${r.family}:${r.weight}:${r.style}`, r.data);
		let f = byFamily.get(r.family);
		if (!f) {
			f = {
				family: r.family,
				id: `custom:${r.family}`,
				source: 'custom',
				weights: [],
				styles: [],
			};
			byFamily.set(r.family, f);
		}
		if (!f.weights.includes(r.weight)) f.weights.push(r.weight);
		if (!f.styles.includes(r.style)) f.styles.push(r.style);
	}
	for (const f of byFamily.values()) f.weights.sort((a, b) => a - b);
	// Invalidate cached data for custom fonts
	for (const key of dataCache.keys()) {
		if (key.startsWith('custom:')) dataCache.delete(key);
	}
	setState({ custom: [...byFamily.values()] });
}

let customRecords: CustomFontRecord[] = [];

export async function loadCustomFonts() {
	try {
		customRecords = await idbGetAll<CustomFontRecord>(STORE);
		rebuildCustomFamilies(customRecords);
	} catch (err) {
		console.error('Failed to load custom fonts', err);
	}
}

export async function addCustomFont(file: File): Promise<string> {
	const data = await file.arrayBuffer();
	const meta = await parseFontMetadata(data, file.name);
	const record: CustomFontRecord = {
		id: `${meta.family}:${meta.weight}:${meta.style}`,
		family: meta.family,
		weight: meta.weight,
		style: meta.style,
		fileName: file.name,
		data,
	};
	customRecords = [
		...customRecords.filter((r) => r.id !== record.id),
		record,
	];
	rebuildCustomFamilies(customRecords);
	try {
		await idbPut(STORE, record);
	} catch (err) {
		console.error('Failed to persist custom font', err);
	}
	return meta.family;
}

export async function removeCustomFamily(family: string) {
	const removed = customRecords.filter((r) => r.family === family);
	customRecords = customRecords.filter((r) => r.family !== family);
	rebuildCustomFamilies(customRecords);
	for (const r of removed) {
		try {
			await idbDelete(STORE, r.id);
		} catch (err) {
			console.error('Failed to delete custom font', err);
		}
	}
}

// ---------------------------------------------------------------------------
// Installed fonts, via the Local Font Access API (Chromium browsers)
// ---------------------------------------------------------------------------

interface LocalFace {
	family: string;
	fullName: string;
	postscriptName: string;
	style: string;
	blob(): Promise<Blob>;
}

declare global {
	interface Window {
		queryLocalFonts?: () => Promise<LocalFace[]>;
	}
}

export const canUseLocalFonts =
	typeof window !== 'undefined' &&
	typeof window.queryLocalFonts === 'function';

const localFaces = new Map<string, LocalFace[]>();

function localVariant(face: LocalFace) {
	return { weight: weightFromName(face.style), style: styleFromName(face.style) };
}

/**
 * Lists the installed fonts. Prompts for permission the first time, so it
 * must be called from a user gesture unless permission was already granted.
 */
export async function loadLocalFonts(): Promise<void> {
	if (!window.queryLocalFonts) return;
	const faces = await window.queryLocalFonts();
	localFaces.clear();
	for (const face of faces) {
		let list = localFaces.get(face.family);
		if (!list) {
			list = [];
			localFaces.set(face.family, list);
		}
		list.push(face);
	}
	const local = [...localFaces]
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([family, faces]): FontFamily => {
			const variants = faces.map(localVariant);
			return {
				family,
				id: `local:${family}`,
				source: 'local',
				weights: [...new Set(variants.map((v) => v.weight))].sort(
					(a, b) => a - b
				),
				styles: [...new Set(variants.map((v) => v.style))],
			};
		});
	setState({ local });
}

/**
 * Loads installed fonts without prompting, if permission was granted before.
 */
export async function loadLocalFontsIfPermitted() {
	if (!canUseLocalFonts) return;
	try {
		const status = await navigator.permissions.query({
			name: 'local-fonts' as PermissionName,
		});
		if (status.state === 'granted') await loadLocalFonts();
	} catch {
		// Permission name not supported
	}
}

async function loadLocalFace(
	family: string,
	weight: number,
	style: FontStyle
): Promise<ArrayBuffer> {
	const faces = localFaces.get(family);
	if (!faces?.length) throw new Error(`Font "${family}" is not installed`);
	const score = (f: LocalFace) => {
		const v = localVariant(f);
		let n = Math.abs(v.weight - weight);
		if (v.style !== style) n += 1000;
		if (/condensed|narrow|compressed|expanded|wide/i.test(f.style)) n += 50;
		return n;
	};
	const face = [...faces].sort((a, b) => score(a) - score(b))[0];
	const data = await (await face.blob()).arrayBuffer();
	return extractFromCollection(data, face.postscriptName);
}
