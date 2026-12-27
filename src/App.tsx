import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StadiumWorkbench } from './layouts/StadiumWorkbench';

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <StadiumWorkbench />
    </ErrorBoundary>
  );
};

export default App;
