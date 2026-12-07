import { useEffect, useRef, useState } from 'react';

/**
 * Like `useState`, but the value is saved to localStorage (debounced).
 *
 * Saved values may come from an older version of the app, so `normalize` can
 * repair them. If it throws, or the value can't be parsed, the initial value
 * is used instead.
 */
export function usePersistentState<T>(
	key: string,
	initial: T | (() => T),
	normalize?: (saved: unknown, fallback: T) => T
) {
	const [value, setValue] = useState<T>(() => {
		const fallback =
			typeof initial === 'function' ? (initial as () => T)() : initial;
		try {
			const raw = localStorage.getItem(key);
			if (raw == null) return fallback;
			const saved: unknown = JSON.parse(raw);
			return normalize ? normalize(saved, fallback) : (saved as T);
		} catch (err) {
			console.warn(`Ignoring invalid localStorage["${key}"]`, err);
			return fallback;
		}
	});

	const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
	useEffect(() => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => {
			try {
				localStorage.setItem(key, JSON.stringify(value));
			} catch (err) {
				console.warn(`Failed to write localStorage["${key}"]`, err);
			}
		}, 300);
		return () => clearTimeout(timer.current);
	}, [key, value]);

	return [value, setValue] as const;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === 'object' && v !== null && !Array.isArray(v);

/** Saved objects are merged over the defaults, so new fields get a value */
export function mergeObject<T extends object>(saved: unknown, fallback: T): T {
	return isObject(saved) ? { ...fallback, ...saved } : fallback;
}

export function oneOf<T extends string>(...allowed: T[]) {
	return (saved: unknown, fallback: T): T =>
		allowed.includes(saved as T) ? (saved as T) : fallback;
}

export function string(saved: unknown, fallback: string): string {
	return typeof saved === 'string' ? saved : fallback;
}

export function boolean(saved: unknown, fallback: boolean): boolean {
	return typeof saved === 'boolean' ? saved : fallback;
}

/** A record of objects, dropping any entries that aren't objects */
export function recordOfObjects<T extends object>(
	saved: unknown,
	fallback: Record<string, T>
): Record<string, T> {
	if (!isObject(saved)) return fallback;
	return Object.fromEntries(
		Object.entries(saved).filter(([, v]) => isObject(v))
	) as Record<string, T>;
}

/** A record of finite numbers, dropping anything else */
export function numberRecord(
	saved: unknown,
	fallback: Record<string, number>
): Record<string, number> {
	if (!isObject(saved)) return fallback;
	return Object.fromEntries(
		Object.entries(saved).filter(
			([, v]) => typeof v === 'number' && Number.isFinite(v)
		)
	) as Record<string, number>;
}
