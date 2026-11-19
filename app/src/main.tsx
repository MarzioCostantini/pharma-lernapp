import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import './index.css'
import App from './App'
import { ContentProvider } from './lib/store'
import { requestPersistence } from './lib/db'

requestPersistence()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <ContentProvider>
        <App />
      </ContentProvider>
    </HashRouter>
  </StrictMode>,
)
