import AuthGate from './AuthGate'
import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './premium.css'
import './softly.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <AuthGate>{(onSignOut, role, accountId) => <App key={accountId} onSignOut={onSignOut} role={role} accountId={accountId}/> }</AuthGate>
  </React.StrictMode>
)
