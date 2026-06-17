import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import Toast from './components/Toast';
import Home from './pages/Home';
import Dashboard from './pages/Dashboard';
import Splitter from './pages/Splitter';
import Merger from './pages/Merger';
import Compressor from './pages/Compressor';
import Rotator from './pages/Rotator';
import Extractor from './pages/Extractor';
import DeletePages from './pages/DeletePages';
import Reorder from './pages/Reorder';
import ToImages from './pages/ToImages';
import { createContext, useContext, useState, useCallback } from 'react';

// Global Toast Context
export const ToastContext = createContext();
export const useToast = () => useContext(ToastContext);

const pageVariants = {
  initial: { opacity: 0, y: 12 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.3, ease: 'easeOut' } },
  exit:    { opacity: 0, y: -8, transition: { duration: 0.2 } },
};

export default function App() {
  const location = useLocation();
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, type = 'info', duration = 4000) => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), duration);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ addToast }}>
      <div id="app-root">
        <Navbar />
        <AnimatePresence mode="wait">
          <motion.main
            key={location.pathname}
            variants={pageVariants}
            initial="initial"
            animate="animate"
            exit="exit"
          >
            <Routes location={location}>
              <Route path="/"             element={<Home />} />
              <Route path="/dashboard"    element={<Dashboard />} />
              <Route path="/split"        element={<Splitter />} />
              <Route path="/merge"        element={<Merger />} />
              <Route path="/compress"     element={<Compressor />} />
              <Route path="/rotate"       element={<Rotator />} />
              <Route path="/extract"      element={<Extractor />} />
              <Route path="/delete-pages" element={<DeletePages />} />
              <Route path="/reorder"      element={<Reorder />} />
              <Route path="/to-images"    element={<ToImages />} />
            </Routes>
          </motion.main>
        </AnimatePresence>
        <Footer />
        <Toast toasts={toasts} onRemove={removeToast} />
      </div>
    </ToastContext.Provider>
  );
}
