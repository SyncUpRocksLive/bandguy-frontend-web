import type { Preview } from '@storybook/svelte';
import '@shared/ui/theme/tokens.css';
import './preview.css';

document.documentElement.dataset.theme = document.documentElement.dataset.theme ?? 'rock-dark';

const preview: Preview = {};

export default preview;
