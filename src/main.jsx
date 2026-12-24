import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import '@fontsource-variable/open-sans/standard.css'
import '@fontsource/unbounded/latin-800.css'
import './index.css'
import App from './App'
import ShopProvider from './store/ShopProvider'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <ShopProvider>
        <App />
      </ShopProvider>
    </HashRouter>
  </StrictMode>,
)
