import { RotateCcw, TriangleAlert } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';

interface Props {
	title?: string;
	children: ReactNode;
	/** The error is cleared when this changes, e.g. when switching templates */
	resetKey?: unknown;
	/** An extra action shown next to "Try again", e.g. resetting a design */
	onReset?: () => void;
	resetLabel?: string;
}

interface State {
	error: Error | null;
	resetKey?: unknown;
}

/**
 * Contains a crash to one part of the page, instead of unmounting the whole
 * app, and lets the user recover.
 */
export class ErrorBoundary extends Component<Props, State> {
	state: State = { error: null, resetKey: this.props.resetKey };

	static getDerivedStateFromError(error: unknown): Partial<State> {
		return { error: error instanceof Error ? error : new Error(String(error)) };
	}

	static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
		if (props.resetKey !== state.resetKey) {
			return { error: null, resetKey: props.resetKey };
		}
		return null;
	}

	componentDidCatch(error: Error, info: ErrorInfo) {
		console.error(error, info.componentStack);
	}

	render() {
		const { error } = this.state;
		if (!error) return this.props.children;
		return (
			<Alert variant="destructive">
				<TriangleAlert />
				<AlertTitle>{this.props.title ?? 'Something went wrong'}</AlertTitle>
				<AlertDescription className="grid gap-3">
					<p className="font-mono text-xs break-words">{error.message}</p>
					<div className="flex flex-wrap gap-2">
						<Button
							size="sm"
							variant="outline"
							onClick={() => this.setState({ error: null })}
						>
							<RotateCcw />
							Try again
						</Button>
						{this.props.onReset ? (
							<Button
								size="sm"
								variant="outline"
								onClick={() => {
									this.props.onReset?.();
									this.setState({ error: null });
								}}
							>
								{this.props.resetLabel ?? 'Reset'}
							</Button>
						) : null}
					</div>
				</AlertDescription>
			</Alert>
		);
	}
}
