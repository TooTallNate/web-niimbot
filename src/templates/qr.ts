import QRCode from 'qrcode';

export interface QrImage {
	src: string;
	modules: number;
}

/**
 * Generates a QR code as an SVG data URL. Returns the number of modules
 * per side so the image can be scaled to a whole number of pixels per module,
 * which keeps it scannable after being printed.
 */
export function qrToDataUrl(text: string, color: string): QrImage {
	const qr = QRCode.create(text || ' ', { errorCorrectionLevel: 'M' });
	const size = qr.modules.size;
	let path = '';
	for (let y = 0; y < size; y++) {
		for (let x = 0; x < size; x++) {
			if (qr.modules.get(y, x)) path += `M${x} ${y}h1v1h-1z`;
		}
	}
	const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="${color}" d="${path}"/></svg>`;
	return {
		src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
		modules: size,
	};
}

export function wifiQrText(opts: {
	ssid: string;
	password: string;
	security: 'WPA' | 'WEP' | 'nopass';
	hidden: boolean;
}) {
	const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
	let s = `WIFI:T:${opts.security};S:${esc(opts.ssid)};`;
	if (opts.security !== 'nopass') s += `P:${esc(opts.password)};`;
	if (opts.hidden) s += 'H:true;';
	return `${s};`;
}
