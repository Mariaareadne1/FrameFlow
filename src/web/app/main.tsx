import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@renderer/index.css'
import { installWebApi } from '../webApi'
import { App } from '@renderer/App'

installWebApi()
document.body.classList.add('web')
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
