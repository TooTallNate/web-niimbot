import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './components/theme-provider';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import './index.css';

// biome-ignore lint/style/noNonNullAssertion: the root element is in index.html
createRoot(document.getElementById('root')!).render(
	<StrictMode>
		<ThemeProvider storageKey="vite-ui-theme">
			<TooltipProvider>
				<App />
				<Toaster />
			</TooltipProvider>
		</ThemeProvider>
	</StrictMode>
);
