import { TriangleAlert } from 'lucide-react';
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogMedia,
	AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { PrinterError } from '@/lib/printer';

export interface ErrorDialogState {
	title: string;
	error: unknown;
	/** Shown as a "Try again" button */
	retry?: () => void;
}

function describe(error: unknown) {
	if (error instanceof PrinterError) {
		return { message: error.message, details: error.details };
	}
	if (error instanceof Error) return { message: error.message, details: undefined };
	return { message: String(error), details: undefined };
}

/**
 * Shows an error which needs the user's attention (e.g. a problem with the
 * printer), until it's dismissed.
 */
export function ErrorDialog({
	state,
	onClose,
}: {
	state: ErrorDialogState | null;
	onClose: () => void;
}) {
	const { message, details } = describe(state?.error);
	return (
		<AlertDialog open={!!state} onOpenChange={(open) => !open && onClose()}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogMedia className="bg-destructive/10 text-destructive">
						<TriangleAlert />
					</AlertDialogMedia>
					<AlertDialogTitle>{state?.title}</AlertDialogTitle>
					<AlertDialogDescription>
						{message}
						{details ? (
							<span className="mt-3 block font-mono text-xs opacity-75">{details}</span>
						) : null}
					</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					{state?.retry ? (
						<>
							<AlertDialogCancel>Dismiss</AlertDialogCancel>
							<AlertDialogAction
								onClick={() => {
									const retry = state.retry;
									onClose();
									retry?.();
								}}
							>
								Try again
							</AlertDialogAction>
						</>
					) : (
						<AlertDialogAction>OK</AlertDialogAction>
					)}
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
