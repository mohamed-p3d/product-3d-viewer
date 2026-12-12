import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { initClickSound } from './lib/sound'

initClickSound()

createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)

// build stamp: 1797023643
