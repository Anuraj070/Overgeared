import React from 'react';

export const SimpleView = React.createContext(false);

// Keep the same inputs and handlers in both layouts.
export function ToolDetails({ title, children }: React.PropsWithChildren<{title: string}>) {
  const simple = React.useContext(SimpleView);
  if (!simple) return <>{children}</>;
  return <details className="tool-details"><summary>{title}</summary>{children}</details>;
}
