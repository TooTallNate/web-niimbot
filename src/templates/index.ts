import {
	CalendarDays,
	GlassWater,
	Mail,
	Mailbox,
	Package,
	QrCode,
	Smile,
	Type,
	Wifi,
} from 'lucide-react';
import { type DateTemplateState, dateTemplate } from './date';
import { DEFAULT_LAYOUT, line } from './layout';
import { type TextTemplateState, textTemplate } from './text';
import type { TemplateDefinition, TemplatePreset } from './types';
import { type WifiTemplateState, wifiTemplate } from './wifi';

// biome-ignore lint/suspicious/noExplicitAny: each template has its own state type
export const TEMPLATES: Record<string, TemplateDefinition<any>> = {
	[textTemplate.id]: textTemplate,
	[wifiTemplate.id]: wifiTemplate,
	[dateTemplate.id]: dateTemplate,
};

const addressLines = () => [
	line('Jane Appleseed', { size: 20, bold: true }),
	line('123 Main Street', { size: 14 }),
	line('Springfield, IL 62704', { size: 14 }),
];

const text = (s: Partial<TextTemplateState>): TextTemplateState => ({
	...DEFAULT_LAYOUT,
	lines: [],
	image: null,
	...s,
});

export const PRESETS: TemplatePreset[] = [
	{
		id: 'return-address',
		templateId: 'text',
		name: 'Return address',
		description: 'Centered lines, each with its own style',
		icon: Mail,
		create: () => text({ lines: addressLines() }),
	},
	{
		id: 'return-address-logo',
		templateId: 'text',
		name: 'Return address with logo',
		description: 'An image or icon on the left, left-aligned text',
		icon: Mailbox,
		create: () =>
			text({
				lines: addressLines(),
				image: { kind: 'icon', name: 'House', strokeWidth: 2 },
				gap: 10,
			}),
	},
	{
		id: 'bin-label',
		templateId: 'text',
		name: 'Storage bin',
		description: 'Big, bold text that fills the label',
		icon: Package,
		create: () =>
			text({
				lines: [
					line('SCREWS', { size: 40, bold: true }),
					line('M3 × 8 mm', { size: 18 }),
				],
				fit: 'fill',
				lineHeight: 1.05,
				border: 2,
				radius: 8,
				padding: 6,
			}),
	},
	{
		id: 'name-tag',
		templateId: 'text',
		name: 'Name tag',
		description: '“Hello, my name is…”',
		icon: Smile,
		create: () =>
			text({
				font: 'Poppins',
				lines: [
					line('HELLO my name is', { size: 12, bold: true }),
					line('Nate', { size: 40, font: 'Caveat', bold: true }),
				],
				fit: 'fill',
				lineHeight: 1.05,
			}),
	},
	{
		id: 'fragile',
		templateId: 'text',
		name: 'Fragile',
		description: 'Shipping warning with an icon',
		icon: GlassWater,
		create: () =>
			text({
				lines: [
					line('FRAGILE', { size: 32, bold: true }),
					line('Handle with care', { size: 14, italic: true }),
				],
				image: { kind: 'icon', name: 'GlassWater', strokeWidth: 2.25 },
				align: 'center',
				fit: 'fill',
				lineHeight: 1.05,
				invert: true,
				radius: 10,
				gap: 6,
			}),
	},
	{
		id: 'qr-link',
		templateId: 'text',
		name: 'QR code',
		description: 'A link or any text as a QR code, with a caption',
		icon: QrCode,
		create: () =>
			text({
				lines: [
					line('Scan me', { size: 20, bold: true }),
					line('example.com', { size: 14 }),
				],
				image: { kind: 'qr', text: 'https://example.com' },
				padding: 4,
			}),
	},
	{
		id: 'wifi',
		templateId: 'wifi',
		name: 'Wi-Fi network',
		description: 'Network name, password and a join QR code',
		icon: Wifi,
		create: (): WifiTemplateState => ({
			...DEFAULT_LAYOUT,
			padding: 4,
			title: 'Wi-Fi',
			ssid: 'MyNetwork',
			password: 'correct horse battery',
			security: 'WPA',
			hidden: false,
			showPassword: true,
			showQr: true,
		}),
	},
	{
		id: 'food',
		templateId: 'date',
		name: 'Food storage',
		description: 'Item name with made-on and use-by dates',
		icon: CalendarDays,
		create: (): DateTemplateState => ({
			...DEFAULT_LAYOUT,
			title: 'Leftover soup',
			dateLabel: 'Made',
			date: '',
			showExpiry: true,
			expiryLabel: 'Use by',
			expiryDays: 4,
			format: 'medium',
			image: null,
		}),
	},
	{
		id: 'blank',
		templateId: 'text',
		name: 'Blank',
		description: 'Start from a single line of text',
		icon: Type,
		create: () => text({ lines: [line('Label', { size: 32 })] }),
	},
];

export function getPreset(id: string) {
	return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}
