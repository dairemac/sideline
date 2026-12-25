import { createRoot } from 'react-dom/client'
import '@fontsource-variable/manrope'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800-italic.css'
import { App } from './App.tsx'
import { browserRepository } from './browser.ts'
import './style.css'
import './match.css'
import './home.css'

createRoot(document.getElementById('root')!).render(<App repository={browserRepository()} />)
