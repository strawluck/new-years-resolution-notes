import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/kalam/300.css'
import '@fontsource/kalam/400.css'
import '@fontsource/kalam/700.css'
import '@fontsource/instrument-sans/400.css'
import '@fontsource/instrument-sans/500.css'
import './styles/page.css'
import App from './App.jsx'

// inside the desktop app (Electron), show only the paper
if (window.deskApp) document.documentElement.classList.add('is-desktop')

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Lets the installed app open and work offline. Only in the built site, so it never
// serves stale files while developing.
if (import.meta.env.PROD && !window.deskApp && "serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js"));
}
