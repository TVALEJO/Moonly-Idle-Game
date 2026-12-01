import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { init, seedDemo } from './store'
import '@fontsource-variable/inter'
import './styles.css'

if (import.meta.env.DEV && location.search.includes('demo')) seedDemo()
else init()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
