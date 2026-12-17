import React, { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CartDrawer } from './CartDrawer';
import { AiFloatingButton } from '../ai/AiFloatingButton';
import { AiAssistantDrawer } from '../ai/AiAssistantDrawer';

export const StoreLayout = () => {
  const [isAiOpen, setIsAiOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors antialiased">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <CartDrawer />
      <AiFloatingButton onClick={() => setIsAiOpen(true)} isOpen={isAiOpen} />
      <AiAssistantDrawer isOpen={isAiOpen} onClose={() => setIsAiOpen(false)} />
      <Footer />
    </div>
  );
};
