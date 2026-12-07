export class NiimbotPacket {
	type: number;
	data: Uint8Array;

	constructor(type: number, data: Uint8Array) {
		this.type = type;
		this.data = data;
	}

	static fromBytes(pkt: Uint8Array): NiimbotPacket {
		// Check packet start and end markers
		if (
			pkt[0] !== 0x55 ||
			pkt[1] !== 0x55 ||
			pkt[pkt.length - 2] !== 0xaa ||
			pkt[pkt.length - 1] !== 0xaa
		) {
			throw new Error('Invalid packet markers');
		}

		const type = pkt[2];
		const length = pkt[3];
		const data = pkt.slice(4, 4 + length);

		// Verify checksum
		let checksum = type ^ length;
		for (const byte of data) {
			checksum ^= byte;
		}

		if (checksum !== pkt[pkt.length - 3]) {
			throw new Error('Checksum verification failed');
		}

		return new NiimbotPacket(type, data);
	}

	toHex(): string {
		return `0x${this.type.toString(16).padStart(2, '0')} [${[...this.data]
			.map((b) => b.toString(16).padStart(2, '0'))
			.join(' ')}]`;
	}

	toBytes(): Uint8Array<ArrayBuffer> {
		let checksum = this.type ^ this.data.length;
		for (const byte of this.data) {
			checksum ^= byte;
		}

		const packet = new Uint8Array(this.data.length + 7);
		packet[0] = 0x55;
		packet[1] = 0x55;
		packet[2] = this.type;
		packet[3] = this.data.length;
		packet.set(this.data, 4);
		packet[packet.length - 3] = checksum;
		packet[packet.length - 2] = 0xaa;
		packet[packet.length - 1] = 0xaa;

		return packet;
	}
}

/**
 * Splits incoming bytes into packets. A notification may hold several
 * packets, or only part of one, so bytes are buffered until a complete
 * packet arrives. Garbage is skipped until the next packet start marker.
 */
export class PacketReader {
	#buffer = new Uint8Array(0);

	push(bytes: Uint8Array): NiimbotPacket[] {
		const merged = new Uint8Array(this.#buffer.length + bytes.length);
		merged.set(this.#buffer);
		merged.set(bytes, this.#buffer.length);
		let buf = merged;
		const packets: NiimbotPacket[] = [];

		while (buf.length >= 2) {
			if (buf[0] !== 0x55 || buf[1] !== 0x55) {
				buf = buf.subarray(1);
				continue;
			}
			if (buf.length < 4) break;
			const total = buf[3] + 7;
			if (buf.length < total) break;
			try {
				packets.push(NiimbotPacket.fromBytes(buf.slice(0, total)));
				buf = buf.subarray(total);
			} catch {
				// Not a valid packet after all; resync on the next marker
				buf = buf.subarray(1);
			}
		}

		this.#buffer = buf.slice();
		return packets;
	}

	clear() {
		this.#buffer = new Uint8Array(0);
	}
}
