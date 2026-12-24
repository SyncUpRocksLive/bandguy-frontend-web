import { mount } from 'svelte'
import '@shared/ui/theme/tokens.css'
import './theme.svelte'
import './App.css'
import App from './App.svelte'

const app = mount(App, {
  target: document.getElementById('app')!,
})

export default app
