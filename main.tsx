import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import NadiTwin from './NadiTwin.tsx'
import './App.css'
import './nadi.css'

// Simple hash-based router — no extra dependency needed
function Root() {
  const [view, setView] = React.useState(
    window.location.hash === '#/nadi' ? 'nadi' : 'main'
  );

  React.useEffect(() => {
    const handler = () => {
      setView(window.location.hash === '#/nadi' ? 'nadi' : 'main');
    };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, []);

  if (view === 'nadi') return <NadiTwin />;
  return <App />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Root />
  </React.StrictMode>,
)
