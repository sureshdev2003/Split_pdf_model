import { createContext, useContext, useState, useCallback } from 'react';

const HistoryContext = createContext();

export function HistoryProvider({ children }) {
  const [history, setHistory] = useState([]);
  const [totalProcessed, setTotalProcessed] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const addEntry = useCallback((entry) => {
    const newEntry = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      ...entry,
    };
    setHistory((prev) => [newEntry, ...prev].slice(0, 50));
    setTotalProcessed((n) => n + 1);
    if (entry.pages) setTotalPages((n) => n + entry.pages);
  }, []);

  const downloadHistory = useCallback(() => {
    const lines = [
      'PDF Toolkit — Session History',
      `Generated: ${new Date().toLocaleString()}`,
      '─'.repeat(50),
      ...history.map((h, i) =>
        `[${i + 1}] ${new Date(h.timestamp).toLocaleTimeString()} | ${h.operation} | ${h.filename} | ${h.pages || 0} pages | ${h.status}`
      ),
      '─'.repeat(50),
      `Total operations: ${history.length}`,
      `Total pages processed: ${totalPages}`,
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'pdf-toolkit-history.txt';
    a.click();
    URL.revokeObjectURL(url);
  }, [history, totalPages]);

  return (
    <HistoryContext.Provider value={{ history, addEntry, downloadHistory, totalProcessed, totalPages }}>
      {children}
    </HistoryContext.Provider>
  );
}

export const useHistory = () => useContext(HistoryContext);
