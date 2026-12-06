import { Field, Section, SwitchField } from '@/components/fields';
import { ImagePlacementControls } from '@/components/editors/image-editor';
import {
	FontField,
	FrameControls,
	TextLayoutControls,
} from '@/components/editors/layout-controls';
import { Input } from '@/components/ui/input';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/select';
import { wifiQrText } from './qr';
import type { LayoutOptions, TemplateDefinition, TextLine } from './types';

export interface WifiTemplateState extends LayoutOptions {
	title: string;
	ssid: string;
	password: string;
	security: 'WPA' | 'WEP' | 'nopass';
	hidden: boolean;
	showPassword: boolean;
	showQr: boolean;
}

const textLine = (
	id: string,
	text: string,
	size: number,
	bold = false
): TextLine => ({ id, text, size, bold, italic: false, underline: false });

export const wifiTemplate: TemplateDefinition<WifiTemplateState> = {
	id: 'wifi',
	name: 'Wi-Fi',
	toLayout(s) {
		const lines: TextLine[] = [];
		if (s.title.trim()) lines.push(textLine('title', s.title, 20, true));
		lines.push(textLine('ssid', s.ssid, 14));
		if (s.showPassword && s.security !== 'nopass' && s.password) {
			lines.push(textLine('password', s.password, 14));
		}
		return {
			...s,
			lines,
			image: s.showQr ? { kind: 'qr', text: wifiQrText(s) } : null,
		};
	},
	Editor({ value, onChange }) {
		const patch = (p: Partial<WifiTemplateState>) =>
			onChange({ ...value, ...p });
		return (
			<div className="grid gap-6">
				<Section
					title="Network"
					description="Scanning the QR code joins the network on most phones."
				>
					<div className="grid gap-4 sm:grid-cols-2">
						<Field label="Network name (SSID)">
							{(id) => (
								<Input
									id={id}
									value={value.ssid}
									onChange={(e) => patch({ ssid: e.target.value })}
								/>
							)}
						</Field>
						<Field label="Security">
							{(id) => (
								<Select
									value={value.security}
									onValueChange={(v) =>
										patch({
											security: v as WifiTemplateState['security'],
										})
									}
								>
									<SelectTrigger id={id} className="w-full">
										<SelectValue />
									</SelectTrigger>
									<SelectContent>
										<SelectItem value="WPA">WPA / WPA2 / WPA3</SelectItem>
										<SelectItem value="WEP">WEP</SelectItem>
										<SelectItem value="nopass">None (open)</SelectItem>
									</SelectContent>
								</Select>
							)}
						</Field>
						{value.security !== 'nopass' ? (
							<Field label="Password">
								{(id) => (
									<Input
										id={id}
										value={value.password}
										onChange={(e) =>
											patch({ password: e.target.value })
										}
									/>
								)}
							</Field>
						) : null}
						<Field label="Title">
							{(id) => (
								<Input
									id={id}
									value={value.title}
									placeholder="Optional"
									onChange={(e) => patch({ title: e.target.value })}
								/>
							)}
						</Field>
					</div>
					<SwitchField
						label="Hidden network"
						checked={value.hidden}
						onCheckedChange={(hidden) => patch({ hidden })}
					/>
					<SwitchField
						label="Print the password"
						checked={value.showPassword}
						onCheckedChange={(showPassword) => patch({ showPassword })}
					/>
					<SwitchField
						label="QR code"
						checked={value.showQr}
						onCheckedChange={(showQr) => patch({ showQr })}
					/>
				</Section>
				<Section title="Text">
					<FontField value={value} onChange={patch} />
					<TextLayoutControls
						value={value}
						onChange={patch}
						hasImage={value.showQr}
					/>
				</Section>
				{value.showQr ? (
					<Section title="QR code">
						<ImagePlacementControls options={value} onChange={patch} />
					</Section>
				) : null}
				<Section title="Frame">
					<FrameControls value={value} onChange={patch} />
				</Section>
			</div>
		);
	},
};
