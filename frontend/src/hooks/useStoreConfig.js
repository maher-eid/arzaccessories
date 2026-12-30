import { useContext } from 'react';
import { AppContext } from '../context/AppContext';

export function useStoreConfig() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useStoreConfig must be used within AppProvider.');
  return context;
}
