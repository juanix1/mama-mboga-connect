import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import LanguageChatShell from './components/LanguageChatShell.jsx'
import './styles.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode><LanguageChatShell><App /></LanguageChatShell></React.StrictMode>
)