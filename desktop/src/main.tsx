import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ActionReceiptProvider } from './components/ActionButton';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ActionReceiptProvider>
      <App />
    </ActionReceiptProvider>
  </React.StrictMode>
);
