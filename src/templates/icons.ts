import {
	ArrowUp,
	Baby,
	Book,
	Box,
	Cable,
	Camera,
	Cat,
	Coffee,
	Dog,
	Droplet,
	Flame,
	Folder,
	Gift,
	GlassWater,
	Heart,
	House,
	Key,
	Leaf,
	type LucideIcon,
	Mail,
	Mailbox,
	MapPin,
	Music,
	Package,
	Phone,
	Plug,
	Printer,
	Recycle,
	Smile,
	Snowflake,
	Sprout,
	Star,
	Sun,
	Tag,
	TriangleAlert,
	Utensils,
	Wifi,
	Wrench,
	Zap,
} from 'lucide-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

export const ICONS: Record<string, LucideIcon> = {
	House,
	Mail,
	Mailbox,
	MapPin,
	Phone,
	Package,
	Box,
	Gift,
	Heart,
	Star,
	Smile,
	TriangleAlert,
	GlassWater,
	ArrowUp,
	Flame,
	Snowflake,
	Droplet,
	Zap,
	Plug,
	Cable,
	Wifi,
	Printer,
	Key,
	Folder,
	Book,
	Music,
	Camera,
	Wrench,
	Tag,
	Recycle,
	Leaf,
	Sprout,
	Sun,
	Coffee,
	Utensils,
	Baby,
	Dog,
	Cat,
};

const cache = new Map<string, string>();

export function iconToDataUrl(
	name: string,
	strokeWidth: number,
	color: string
): string {
	const key = `${name}:${strokeWidth}:${color}`;
	let url = cache.get(key);
	if (!url) {
		const Icon = ICONS[name] ?? Star;
		const markup = renderToStaticMarkup(
			createElement(Icon, { size: 256, color, strokeWidth })
		);
		url = `data:image/svg+xml;utf8,${encodeURIComponent(markup)}`;
		cache.set(key, url);
	}
	return url;
}
