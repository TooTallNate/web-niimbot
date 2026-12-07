import { useCallback, useEffect, useState } from 'react';
import type { Bit } from '@/lib/printer';
import { type PaperInfo, PRINTER_MODELS, PrinterClient, type RollInfo } from '@/lib/printer';

export const bluetoothSupported =
	typeof navigator !== 'undefined' && 'bluetooth' in navigator;

export type PrintStatus =
	| { state: 'idle' }
	| { state: 'connecting' }
	| {
			state: 'printing';
			/** 0 to 1, across every page */
			progress: number;
			/** The canvas column being sent, for highlighting in the preview */
			column: number;
			/** The page being sent, and how many will be (pages × copies) */
			step: number;
			steps: number;
	  }
	| { state: 'finishing'; printed: number; total: number };

/** A page to print, and where it starts on the label's canvas */
export interface PrintJobPage {
	lines: Bit[][];
	start: number;
}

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

export interface PrinterModelInfo {
	id: number;
	name: string;
	dpi: number;
	supported: boolean;
}

function modelInfo(client: PrinterClient | null): PrinterModelInfo | null {
	const id = client?.modelId;
	if (id === undefined) return null;
	const known = PRINTER_MODELS[id];
	return known ? { id, ...known } : { id, name: `Unknown model ${id}`, dpi: 0, supported: false };
}

export function usePrinter() {
	const [deviceName, setDeviceName] = useState<string | null>(
		() => connectedClient()?.device?.name ?? null
	);
	const [model, setModel] = useState(() => modelInfo(connectedClient()));
	const [roll, setRoll] = useState<RollInfo | null>(() => connectedClient()?.roll ?? null);
	const [paper, setPaper] = useState<PaperInfo | null>(() => connectedClient()?.paper ?? null);
	const [status, setStatus] = useState<PrintStatus>({ state: 'idle' });

	useEffect(() => {
		const update = () => {
			const client = connectedClient();
			setDeviceName(client?.device?.name ?? null);
			setModel(modelInfo(client));
			setRoll(client?.roll ?? null);
			setPaper(client?.paper ?? null);
		};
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
			// Find out what's loaded, to pick the label type and size
			await client.detectModel();
			await client.readRoll();
			await client.readPaperInfo();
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
			pages: PrintJobPage[],
			opts: { density: number; copies: number; labelType?: number }
		) => {
			const client = connectedClient();
			if (!client) throw new Error('Connect to the printer first');
			setStatus({ state: 'printing', progress: 0, column: 0, step: 0, steps: 1 });
			try {
				const job = client.printImage(
					pages.map((p) => p.lines),
					{ density: opts.density, quantity: opts.copies, labelType: opts.labelType }
				);
				for await (const event of job) {
					if (event.type === 'WRITE_LINE') {
						const page = pages[event.page];
						setStatus({
							state: 'printing',
							progress: (event.step + (event.line + 1) / page.lines.length) / event.steps,
							column: page.start + event.line,
							step: event.step,
							steps: event.steps,
						});
					} else if (event.type === 'PAGE_STATUS') {
						setStatus({ state: 'finishing', printed: event.page, total: event.total });
					}
				}
			} finally {
				setStatus({ state: 'idle' });
				setRoll(client.roll ?? null);
			}
		},
		[]
	);

	return { deviceName, model, roll, paper, status, connect, disconnect, print };
}
