import { NiimbotPacket, PacketReader } from './packet';
import { binaryStringToBytes, sleep } from './util';

export type Bit = 0 | 1;

// Service UUIDs
//49535343-fe7d-4ae5-8fa9-9fafd205e455 (Handle: 12): Unknown
//e7810a71-73ae-499d-8c15-faa9aef0c3f2 (Handle: 23): Unknown
const SERVICE_UUID = 'e7810a71-73ae-499d-8c15-faa9aef0c3f2';

// Characteristic UUIDs
//const characteristicUuid = "bef8d6c9-9c21-4c9e-b632-bd58c1009f9f";

export enum InfoEnum {
	DENSITY = 1,
	PRINTSPEED = 2,
	LABELTYPE = 3,
	LANGUAGETYPE = 6,
	AUTOSHUTDOWNTIME = 7,
	DEVICETYPE = 8,
	SOFTVERSION = 9,
	BATTERY = 10,
	DEVICESERIAL = 11,
	HARDVERSION = 12,
}

export enum RequestCodeEnum {
	GET_INFO = 64,
	GET_RFID = 26,
	HEARTBEAT = 220,
	SET_LABEL_TYPE = 35,
	SET_LABEL_DENSITY = 33,
	START_PRINT = 1,
	END_PRINT = 243,
	START_PAGE_PRINT = 3,
	END_PAGE_PRINT = 227,
	ALLOW_PRINT_CLEAR = 32,
	SET_DIMENSION = 19,
	SET_QUANTITY = 21,
	GET_PRINT_STATUS = 163,
	GET_PAPER_INFO = 0x59,
}

/** Sent by the printer when it rejects a command */
const ERROR_RESPONSE = 0xdb;
/** Sent by the printer for commands it doesn't support */
const NOT_SUPPORTED_RESPONSE = 0x00;
/** Heartbeat responses vary between printer models */
const HEARTBEAT_RESPONSES = [0xdd, 0xde, 0xdf, 0xd9];

const COMMAND_TIMEOUT = 10_000;
/**
 * How long to keep waiting for the expected reply after the printer sends an
 * error or "not supported" packet, which may belong to an earlier command
 */
const REJECTION_GRACE = 1000;

/**
 * Error codes sent with an error response (from niimbluelib's
 * `PrinterErrorCode`), described with what to do about them
 */
const PRINTER_ERRORS: Record<number, string> = {
	0x01: 'The lid is open. Close it and try again.',
	0x02: 'The printer is out of labels.',
	0x03: 'The battery is too low to print. Charge the printer and try again.',
	0x04: 'There is a problem with the battery.',
	0x05: 'The print was cancelled on the printer.',
	0x06: 'The printer could not read the print data.',
	0x07: 'The printer is too hot. Let it cool down and try again.',
	0x08:
		"The printer can't find the position of the labels. Open the lid, make sure the roll is seated and its end is under the print head, then close the lid and try again. If it still fails, turn the printer off and on.",
	0x09: 'The printer is busy with another print.',
	0x0a: 'The print head is missing.',
	0x0b: 'The printer is too cold to print.',
	0x0c: 'The print head is loose.',
	0x10: "The label roll isn't supported by this printer.",
	0x11: "The printer couldn't set the label type.",
	0x13: "The printer couldn't set the darkness.",
	0x16: 'Communication with the printer failed.',
	0x34: 'The printer timed out waiting for print data.',
};

function describePrinterError(packet: NiimbotPacket, command: string) {
	const code = packet.data[0];
	const description = code === undefined ? undefined : PRINTER_ERRORS[code];
	return {
		message: description ?? `The printer rejected the ${command} command.`,
		details: `Error ${code ?? '?'} on ${command} · ${packet.toHex()}`,
	};
}

function commandName(code: number) {
	return RequestCodeEnum[code] ?? `0x${code.toString(16)}`;
}

export class PrinterError extends Error {
	name = 'PrinterError';
	constructor(
		message: string,
		readonly reason: 'error' | 'not-supported' | 'timeout' | 'disconnected' | 'other' = 'other',
		/** The printer's error code, for `error` responses */
		readonly code?: number,
		/** Technical details (e.g. the error code and command), for troubleshooting */
		readonly details?: string
	) {
		super(message);
	}
}

const isNotSupported = (err: unknown) =>
	err instanceof PrinterError && err.reason === 'not-supported';

interface PendingCommand {
	requestCode: number;
	expected: Set<number>;
	resolve: (packet: NiimbotPacket) => void;
	reject: (err: Error) => void;
	rejectionTimer?: ReturnType<typeof setTimeout>;
}

/** Label types (from niimbluelib's `LabelType`) */
export const LABEL_TYPES: Record<number, string> = {
	1: 'With gaps',
	2: 'Black mark',
	3: 'Continuous',
	4: 'Perforated',
	5: 'Transparent',
	6: 'PVC tag',
	10: 'Black mark with gaps',
	11: 'Heat shrink tube',
};

/** What the RFID tag of a genuine label roll says about it */
export interface RollInfo {
	uuid: string;
	barcode: string;
	serial: string;
	totalLabels: number;
	usedLabels: number;
	labelType: number;
}

function parseRollInfo(data: Uint8Array): RollInfo | null {
	// The first byte is 0 when there is no tag
	if (data.length < 9 || data[0] === 0) return null;
	const hex = (bytes: Uint8Array) =>
		[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
	const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);
	let i = 8;
	const readString = () => {
		const len = data[i++];
		if (len === undefined || i + len > data.length) throw new Error('truncated');
		const value = text(data.subarray(i, i + len));
		i += len;
		return value;
	};
	try {
		const uuid = hex(data.subarray(0, 8));
		const barcode = readString();
		const serial = readString();
		if (i + 5 > data.length) throw new Error('truncated');
		return {
			uuid,
			barcode,
			serial,
			totalLabels: (data[i] << 8) | data[i + 1],
			usedLabels: (data[i + 2] << 8) | data[i + 3],
			labelType: data[i + 4],
		};
	} catch {
		console.warn('Could not parse the label roll info', data);
		return null;
	}
}

/** The size of the loaded labels, as reported by the printer */
export interface PaperInfo {
	/** Along the feed direction, including the gap */
	lengthMm: number;
	lengthPx: number;
	gapMm: number;
	gapPx: number;
	widthMm: number;
	widthPx: number;
	labelType: number;
}

/** Parsed as by niimbluelib, which only trusts the 18-byte form */
function parsePaperInfo(data: Uint8Array): PaperInfo | null {
	if (data.length !== 18) return null;
	const u16 = (i: number) => (data[i] << 8) | data[i + 1];
	return {
		gapPx: u16(0),
		lengthPx: u16(2),
		labelType: data[4],
		gapMm: u16(5) / 10,
		lengthMm: u16(7) / 10,
		widthPx: u16(9),
		widthMm: u16(11) / 10,
	};
}

/** Printer models by the id they report (from niimbluelib) */
export const PRINTER_MODELS: Record<number, { name: string; dpi: number; supported: boolean }> = {
	512: { name: 'D11', dpi: 203, supported: true },
	514: { name: 'D11S', dpi: 203, supported: false },
	528: { name: 'D11_H', dpi: 300, supported: false },
	531: { name: 'D11 Pro', dpi: 300, supported: false },
	2304: { name: 'D110', dpi: 203, supported: true },
	2305: { name: 'D110', dpi: 203, supported: true },
	2320: { name: 'D110_M', dpi: 203, supported: false },
	2560: { name: 'D101', dpi: 203, supported: false },
};

export class PrinterClient {
	device?: BluetoothDevice;
	/** The model id the printer reported, if it did */
	modelId?: number;
	/** The label roll, as read from its RFID tag (`null` if it has none) */
	roll?: RollInfo | null;
	/** The size of the loaded labels (`null` if the printer doesn't say) */
	paper?: PaperInfo | null;
	characteristic?: BluetoothRemoteGATTCharacteristic;
	#heartbeatInterval?: ReturnType<typeof setInterval>;
	#commandQueue: Promise<unknown> = Promise.resolve();
	#printing = false;
	#reader = new PacketReader();
	#pending: PendingCommand | null = null;
	/**
	 * Features this printer said it doesn't support, so they aren't retried.
	 * Only commands whose support doesn't depend on their value are
	 * remembered (a printer may reject one density but accept another).
	 */
	#unsupported = new Set<number>();
	static #rememberUnsupported = new Set<number>([
		RequestCodeEnum.SET_QUANTITY,
		RequestCodeEnum.GET_PRINT_STATUS,
		RequestCodeEnum.ALLOW_PRINT_CLEAR,
	]);

	constructor(
		device: BluetoothDevice,
		characteristic: BluetoothRemoteGATTCharacteristic
	) {
		this.device = device;
		this.characteristic = characteristic;
		device.addEventListener(
			'gattserverdisconnected',
			this.onDisconnect.bind(this)
		);
		characteristic.addEventListener(
			'characteristicvaluechanged',
			this.onNotification.bind(this)
		);
	}

	private onNotification(event: Event) {
		const value = (event.target as BluetoothRemoteGATTCharacteristic).value;
		if (!value) return;
		const bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
		for (const packet of this.#reader.push(bytes)) {
			this.onPacket(packet);
		}
	}

	private onPacket(packet: NiimbotPacket) {
		console.debug('Printer →', packet.toHex());
		const pending = this.#pending;
		if (!pending) return;
		if (pending.expected.has(packet.type)) {
			this.#pending = null;
			clearTimeout(pending.rejectionTimer);
			pending.resolve(packet);
		} else if (
			(packet.type === ERROR_RESPONSE || packet.type === NOT_SUPPORTED_RESPONSE) &&
			!pending.rejectionTimer
		) {
			const name = commandName(pending.requestCode);
			let err: PrinterError;
			if (packet.type === ERROR_RESPONSE) {
				const { message, details } = describePrinterError(packet, name);
				err = new PrinterError(message, 'error', packet.data[0], details);
			} else {
				err = new PrinterError(`The printer does not support ${name}`, 'not-supported');
			}
			pending.rejectionTimer = setTimeout(() => {
				if (this.#pending !== pending) return;
				this.#pending = null;
				pending.reject(err);
			}, REJECTION_GRACE);
		}
	}

	static async connect(deviceNamePrefix: string): Promise<PrinterClient> {
		const device = await navigator.bluetooth.requestDevice({
			filters: [{ namePrefix: deviceNamePrefix }],
			optionalServices: [SERVICE_UUID],
		});

		const server = await device.gatt?.connect();
		if (!server) throw new Error('Failed to connect to GATT server');

		// Find the correct service and characteristic
		let characteristic: BluetoothRemoteGATTCharacteristic | undefined;
		const service = await server.getPrimaryService(SERVICE_UUID);
		const characteristics = await service.getCharacteristics();
		for (const char of characteristics) {
			const properties = char.properties;
			if (
				properties.read &&
				properties.writeWithoutResponse &&
				properties.notify
			) {
				characteristic = char;
				break;
			}
		}
		if (!characteristic)
			throw new Error('Required characteristic not found');

		const client = new PrinterClient(device, characteristic);
		// Notifications stay on for the whole connection, so that replies are
		// never missed between commands
		await characteristic.startNotifications();
		return client;
	}

	disconnect(): void {
		if (this.device?.gatt?.connected) {
			this.device.gatt.disconnect();
		}
	}

	private onDisconnect() {
		clearInterval(this.#heartbeatInterval);
		this.#pending?.reject(new PrinterError('The printer disconnected', 'disconnected'));
		this.#pending = null;
		this.#reader.clear();
		this.device = undefined;
		this.characteristic = undefined;
	}

	/**
	 * Sends a command and waits for its reply, which is identified by its
	 * packet type (the request code plus an offset that depends on the
	 * command). Commands share one characteristic, so they never overlap
	 * (e.g. a heartbeat in the middle of a print).
	 */
	private sendCommand(
		requestCode: RequestCodeEnum,
		data: Uint8Array,
		responseTypes: number[] = [requestCode + 1],
		timeoutMs = COMMAND_TIMEOUT
	): Promise<NiimbotPacket> {
		const result = this.#commandQueue.then(() =>
			this.sendCommandNow(requestCode, data, responseTypes, timeoutMs)
		);
		this.#commandQueue = result.catch(() => {});
		return result;
	}

	private async sendCommandNow(
		requestCode: RequestCodeEnum,
		data: Uint8Array,
		responseTypes: number[],
		timeoutMs: number
	): Promise<NiimbotPacket> {
		const { characteristic } = this;
		if (!characteristic) {
			throw new PrinterError('Not connected to printer', 'disconnected');
		}
		if (this.#unsupported.has(requestCode)) {
			throw new PrinterError(
				`The printer does not support ${commandName(requestCode)}`,
				'not-supported'
			);
		}

		let timeout: ReturnType<typeof setTimeout> | undefined;
		let pending: PendingCommand | undefined;
		const response = new Promise<NiimbotPacket>((resolve, reject) => {
			pending = { requestCode, expected: new Set(responseTypes), resolve, reject };
			this.#pending = pending;
			timeout = setTimeout(() => {
				this.#pending = null;
				reject(
					new PrinterError(
						`The printer didn't respond to ${commandName(requestCode)}`,
						'timeout'
					)
				);
			}, timeoutMs);
		});

		const packet = new NiimbotPacket(requestCode, data);
		console.debug('Printer ←', packet.toHex(), commandName(requestCode));
		try {
			await characteristic.writeValueWithoutResponse(packet.toBytes());
			return await response;
		} catch (err) {
			if (isNotSupported(err) && PrinterClient.#rememberUnsupported.has(requestCode)) {
				this.#unsupported.add(requestCode);
			}
			throw err;
		} finally {
			clearTimeout(timeout);
			clearTimeout(pending?.rejectionTimer);
			this.#pending = null;
		}
	}

	async writeRaw(data: Uint8Array<ArrayBuffer>) {
		if (!this.characteristic) {
			throw new PrinterError('Not connected to printer');
		}
		await this.characteristic.writeValue(data);
	}

	/**
	 * Prints a label made of one or more pages (e.g. one per die-cut circle,
	 * which the printer sees as separate labels), `quantity` times.
	 */
	async *printImage(
		pages: Bit[][][],
		{
			density = 3,
			quantity = 1,
			labelType,
		}: {
			density?: number;
			quantity?: number;
			/** Defaults to the type the label roll says it is */
			labelType?: number;
		} = {}
	) {
		if (this.#printing) throw new Error('Already printing');
		this.#printing = true;
		try {
			yield* this.#printImage(pages, density, quantity, labelType);
		} finally {
			this.#printing = false;
		}
	}

	async *#printImage(
		pages: Bit[][][],
		density: number,
		quantity: number,
		labelTypeOverride: number | undefined
	) {
		if (pages.length === 0 || pages.some((p) => p.length === 0 || p[0].length === 0)) {
			throw new Error('Nothing to print');
		}

		// These are settings, not essential: if the printer rejects one (e.g. a
		// density it doesn't support), it prints with its own default
		await this.optional(() => this.setLabelDensity(density), 'density');
		// Use the label type the roll says it is: forcing "with gaps" on a roll
		// that's registered differently (e.g. by black marks) makes the
		// printer lose track of where labels start
		let labelType = labelTypeOverride;
		if (labelType === undefined) {
			// The roll may have been swapped since connecting
			const roll = await this.readRoll();
			labelType = roll && LABEL_TYPES[roll.labelType] ? roll.labelType : 1;
		}
		await this.optional(() => this.setLabelType(labelType), 'label type');
		try {
			await this.startPrint();
		} catch (err) {
			// Close any print job left open (e.g. by an earlier failed print), so
			// the printer is in a clean state
			await this.endPrint().catch(() => {});
			// A job left open makes the printer busy, so try once more
			if (!(err instanceof PrinterError && err.code === 0x09)) throw err;
			await this.startPrint();
		}

		try {
			// A single page can be printed several times by the printer itself.
			// Otherwise (or if the printer doesn't support it) every page of
			// every copy is sent separately.
			let copiesByPrinter = pages.length === 1 ? quantity : 1;
			const sequence: number[] = [];
			for (let copy = 0; copy < (copiesByPrinter > 1 ? 1 : quantity); copy++) {
				for (let p = 0; p < pages.length; p++) sequence.push(p);
			}

			let printed = 0;
			for (let i = 0; i < sequence.length; i++) {
				const page = sequence[i];
				const lines = pages[page];
				await this.optional(() => this.allowPrintClear(), 'print clear');
				await this.startPagePrint();
				await this.setDimension(lines.length, lines[0].length);
				if (i === 0 && copiesByPrinter > 1) {
					try {
						await this.setQuantity(copiesByPrinter);
					} catch (err) {
						if (!isNotSupported(err)) throw err;
						console.warn('Printer does not support copies; sending each as a page');
						for (let copy = 1; copy < copiesByPrinter; copy++) sequence.push(page);
						copiesByPrinter = 1;
					}
				}
				for (let line = 0; line < lines.length; line++) {
					await this.writeRaw(this._encodeLine(line, lines[line]).toBytes());
					yield { type: 'WRITE_LINE' as const, page, line, step: i, steps: sequence.length };
					// Give the printer time to process each line
					await sleep(10);
				}
				await this.retryUntil(() => this.endPagePrint(), 5000, 'finish the page');

				// Wait for the page to come out before sending the next one, so
				// the printer finds the next label's gap first
				printed += copiesByPrinter;
				yield* this.#waitForPages(printed);
			}
			yield { type: 'END_PAGE' as const };
		} catch (err) {
			// Always close the print job, so the printer isn't left waiting
			// for the rest of a page (and feeding the next label)
			await this.endPrint().catch(() => {});
			throw err;
		}

		// The printer reports success once it has finished printing
		await this.retryUntil(() => this.endPrint(), 15_000, 'end the print job');
	}

	/**
	 * Waits until the printer reports `total` pages printed in this job.
	 * Printers which don't report their status get a short pause instead, and
	 * are waited on by ending the print job.
	 */
	async *#waitForPages(total: number) {
		let previousPage = 0;
		const deadline = Date.now() + 15_000 + total * 5000;
		while (previousPage < total) {
			if (Date.now() > deadline) {
				throw new PrinterError('Timed out waiting for the printer to finish', 'timeout');
			}
			let status: Awaited<ReturnType<PrinterClient['getPrintStatus']>>;
			try {
				status = await this.getPrintStatus();
			} catch (err) {
				if (!isNotSupported(err)) throw err;
				console.warn('Printer does not report print status');
				await sleep(1500);
				return;
			}
			if (status && status.page !== previousPage) {
				previousPage = status.page;
				yield { type: 'PAGE_STATUS' as const, ...status, total };
			}
			if (previousPage < total) await sleep(100);
		}
	}

	private async optional(fn: () => Promise<unknown>, what: string) {
		try {
			await fn();
		} catch (err) {
			if (!(err instanceof PrinterError) || err.reason === 'disconnected') throw err;
			console.warn(`Couldn't set the ${what}; using the printer's default`, err);
		}
	}

	/** Repeats a command until it reports success */
	private async retryUntil(fn: () => Promise<boolean>, timeoutMs: number, what: string) {
		const deadline = Date.now() + timeoutMs;
		while (!(await fn())) {
			if (Date.now() > deadline) {
				throw new PrinterError(`The printer couldn't ${what}`, 'timeout');
			}
			await sleep(50);
		}
	}

	_encodeLine(lineNumber: number, line: Bit[]) {
		const header = new Uint8Array(6);
		const headerView = new DataView(header.buffer);
		headerView.setUint16(0, lineNumber, false);
		header[2] = 0;
		header[3] = 0;
		header[4] = 0;
		header[5] = 1;
		const packet = new NiimbotPacket(
			0x85,
			new Uint8Array([...header, ...binaryStringToBytes(line.join(''))])
		);
		return packet;
	}

	async heartbeat() {
		const packet = await this.sendCommand(
			RequestCodeEnum.HEARTBEAT,
			new Uint8Array([1]),
			HEARTBEAT_RESPONSES
		);
		let closingState: number | undefined;
		let powerLevel: number | undefined;
		let paperState: number | undefined;
		let rfidReadState: number | undefined;
		switch (packet.data.length) {
			case 20:
				paperState = packet.data[18];
				rfidReadState = packet.data[19];
				break;
			case 13:
				closingState = packet.data[9];
				powerLevel = packet.data[10];
				paperState = packet.data[11];
				rfidReadState = packet.data[12];
				break;
			case 19:
				closingState = packet.data[15];
				powerLevel = packet.data[16];
				paperState = packet.data[17];
				rfidReadState = packet.data[18];
				break;
			case 10:
				closingState = packet.data[8];
				powerLevel = packet.data[9];
				rfidReadState = packet.data[8];
				break;
			case 9:
				closingState = packet.data[8];
				break;
		}
		return {
			closingState,
			powerLevel,
			paperState,
			rfidReadState,
		};
	}

	startHeartbeat(interval = 5000) {
		clearInterval(this.#heartbeatInterval);
		this.#heartbeatInterval = setInterval(async () => {
			// The print sequence keeps the connection alive on its own
			if (this.#printing || !this.characteristic) return;
			try {
				await this.heartbeat();
			} catch (err) {
				console.warn('Printer heartbeat failed', err);
			}
		}, interval);
	}

	async getInfo(key: InfoEnum, timeoutMs?: number): Promise<Uint8Array> {
		const response = await this.sendCommand(
			RequestCodeEnum.GET_INFO,
			new Uint8Array([key]),
			[RequestCodeEnum.GET_INFO + key],
			timeoutMs
		);
		return response.data;
	}

	/**
	 * Reads the RFID tag of the label roll. Genuine rolls say what type of
	 * labels they are (e.g. with gaps, or with black marks), which the
	 * printer needs to know to find where each label starts.
	 */
	async readRoll(): Promise<RollInfo | null> {
		try {
			const response = await this.sendCommand(
				RequestCodeEnum.GET_RFID,
				new Uint8Array([1]),
				[RequestCodeEnum.GET_RFID + 1],
				3000
			);
			this.roll = parseRollInfo(response.data);
		} catch (err) {
			console.warn('Could not read the label roll', err);
			this.roll = null;
		}
		console.info('Label roll:', this.roll);
		return this.roll;
	}

	/** Asks the printer for the size of the loaded labels, if it supports it */
	async readPaperInfo(): Promise<PaperInfo | null> {
		try {
			const response = await this.sendCommand(
				RequestCodeEnum.GET_PAPER_INFO,
				new Uint8Array([1]),
				[RequestCodeEnum.GET_PAPER_INFO + 16],
				3000
			);
			this.paper = parsePaperInfo(response.data);
		} catch (err) {
			console.warn('Could not read the label size', err);
			this.paper = null;
		}
		console.info('Label size:', this.paper);
		return this.paper;
	}

	/** Asks the printer for its model. Returns `undefined` if it doesn't say. */
	async detectModel(): Promise<number | undefined> {
		try {
			const data = await this.getInfo(InfoEnum.DEVICETYPE, 3000);
			if (data.length >= 2) this.modelId = (data[0] << 8) | data[1];
			else if (data.length === 1) this.modelId = data[0];
		} catch (err) {
			console.warn('Could not detect the printer model', err);
		}
		return this.modelId;
	}

	async setLabelType(n: number): Promise<boolean> {
		if (!LABEL_TYPES[n]) {
			throw new Error(`Unknown label type ${n}`);
		}

		const response = await this.sendCommand(
			RequestCodeEnum.SET_LABEL_TYPE,
			new Uint8Array([n]),
			[RequestCodeEnum.SET_LABEL_TYPE + 16]
		);

		return Boolean(response.data[0]);
	}

	async setLabelDensity(n: number): Promise<boolean> {
		// D-series printers (D11, D110, D101) support 1-3; others go up to 5
		if (n < 1 || n > 5) {
			throw new Error('Label density must be between 1 and 5');
		}

		const response = await this.sendCommand(
			RequestCodeEnum.SET_LABEL_DENSITY,
			new Uint8Array([n]),
			[RequestCodeEnum.SET_LABEL_DENSITY + 16]
		);

		return Boolean(response.data[0]);
	}

	async startPrint(): Promise<boolean> {
		const response = await this.sendCommand(
			RequestCodeEnum.START_PRINT,
			new Uint8Array([1])
		);
		return Boolean(response.data[0]);
	}

	async endPrint(): Promise<boolean> {
		const response = await this.sendCommand(
			RequestCodeEnum.END_PRINT,
			new Uint8Array([1])
		);
		return Boolean(response.data[0]);
	}

	async startPagePrint(): Promise<boolean> {
		const response = await this.sendCommand(
			RequestCodeEnum.START_PAGE_PRINT,
			new Uint8Array([1])
		);
		return Boolean(response.data[0]);
	}

	async endPagePrint(): Promise<boolean> {
		const response = await this.sendCommand(
			RequestCodeEnum.END_PAGE_PRINT,
			new Uint8Array([1])
		);
		return Boolean(response.data[0]);
	}

	async allowPrintClear(): Promise<boolean> {
		const response = await this.sendCommand(
			RequestCodeEnum.ALLOW_PRINT_CLEAR,
			new Uint8Array([1]),
			[RequestCodeEnum.ALLOW_PRINT_CLEAR + 16]
		);
		return Boolean(response.data[0]);
	}

	async setDimension(w: number, h: number): Promise<boolean> {
		const data = new Uint8Array(4);
		const view = new DataView(data.buffer);
		view.setUint16(0, w, false);
		view.setUint16(2, h, false);
		const response = await this.sendCommand(
			RequestCodeEnum.SET_DIMENSION,
			data
		);
		return Boolean(response.data[0]);
	}

	async setQuantity(n: number): Promise<boolean> {
		const data = new Uint8Array(2);
		const view = new DataView(data.buffer);
		view.setUint16(0, n, false);
		const response = await this.sendCommand(
			RequestCodeEnum.SET_QUANTITY,
			data
		);
		return Boolean(response.data[0]);
	}

	async getPrintStatus(): Promise<{
		page: number;
		progress1: number;
		progress2: number;
	} | null> {
		const response = await this.sendCommand(
			RequestCodeEnum.GET_PRINT_STATUS,
			new Uint8Array([1]),
			[RequestCodeEnum.GET_PRINT_STATUS + 16]
		);
		const { data } = response;
		if (data.length < 2) {
			console.debug('Ignoring short print status', response.toHex());
			return null;
		}
		return {
			page: (data[0] << 8) | data[1],
			progress1: data[2] ?? 0,
			progress2: data[3] ?? 0,
		};
	}
}
