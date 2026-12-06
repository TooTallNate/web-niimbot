import { useCallback, useEffect, useState } from 'react';
import type { Bit } from '@/lib/printer';
import { PrinterClient } from '@/lib/printer';

export const bluetoothSupported =
	typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export type PrintStatus =
	| { state: 'idle' }
	| { state: 'connecting' }
	| { state: 'printing'; line: number; total: number; page: number; copies: number }
	| { state: 'finishing'; page: number; copies: number };

interface PrinterStore {
	client: PrinterClient | null;
	listeners: Set<() => void>;
}

/**
 * The connection lives outside of React so that re-mounting components (or
 * hot reloading this module during development) never drops it. The browser
 * closes it when the page is closed.
 */
const store: PrinterStore = import.meta.hot?.data.printerStore ?? {
	client: null,
	listeners: new Set(),
};
if (import.meta.hot) import.meta.hot.data.printerStore = store;

function setClient(client: PrinterClient | null) {
	store.client = client;
	for (const l of store.listeners) l();
}

function connectedClient() {
	const c = store.client;
	return c?.device?.gatt?.connected ? c : null;
}

export function usePrinter() {
	const [deviceName, setDeviceName] = useState<string | null>(
		() => connectedClient()?.device?.name ?? null
	);
	const [status, setStatus] = useState<PrintStatus>({ state: 'idle' });

	useEffect(() => {
		const update = () => setDeviceName(connectedClient()?.device?.name ?? null);
		store.listeners.add(update);
		update();
		return () => {
			store.listeners.delete(update);
		};
	}, []);

	const disconnect = useCallback(() => {
		store.client?.disconnect();
		setClient(null);
	}, []);

	const connect = useCallback(async (namePrefix: string) => {
		const existing = connectedClient();
		if (existing) return existing;
		setStatus({ state: 'connecting' });
		try {
			const client = await PrinterClient.connect(namePrefix);
			client.startHeartbeat();
			client.device?.addEventListener('gattserverdisconnected', () => {
				if (store.client === client) setClient(null);
			});
			setClient(client);
			return client;
		} finally {
			setStatus({ state: 'idle' });
		}
	}, []);

	const print = useCallback(
		async (
			lines: Bit[][],
			opts: { namePrefix: string; density: number; copies: number }
		) => {
			const client = await connect(opts.namePrefix);
			const total = lines.length;
			setStatus({ state: 'printing', line: 0, total, page: 0, copies: opts.copies });
			try {
				for await (const event of client.printImage(lines, opts.density, opts.copies)) {
					if (event.type === 'WRITE_LINE') {
						setStatus({
							state: 'printing',
							line: event.line + 1,
							total,
							page: 0,
							copies: opts.copies,
						});
					} else if (event.type === 'END_PAGE') {
						setStatus({ state: 'finishing', page: 0, copies: opts.copies });
					} else if (event.type === 'PAGE_STATUS') {
						setStatus({ state: 'finishing', page: event.page, copies: opts.copies });
					}
				}
			} finally {
				setStatus({ state: 'idle' });
			}
		},
		[connect]
	);

	return { deviceName, status, connect, disconnect, print };
}
