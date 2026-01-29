
import React, { useState, useEffect } from 'react';
import Navigation from './components/Navigation';
import Hero from './components/Hero';
import PracticeSection from './components/PracticeSection';
import TestDetails from './components/TestDetails';
import QuizEngine from './components/QuizEngine';
import Pricing from './components/Pricing';
import PaymentOverlay from './components/PaymentOverlay';
import Footer from './components/Footer';
import Login from './components/Login';
import { Chapter, Plan, User } from './types';
import { DB } from './services/db';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [selectedChapter, setSelectedChapter] = useState<Chapter | null>(null);
  const [quizMode, setQuizMode] = useState<'practice' | 'test'>('test');
  const [activeQuizChapter, setActiveQuizChapter] = useState<Chapter | null>(null);
  const [lastMarks, setLastMarks] = useState<number>(0);
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const [needsKey, setNeedsKey] = useState(false);

  useEffect(() => {
    const savedUser = DB.getUser();
    if (savedUser) setUser(savedUser);
    
    const savedTheme = DB.getTheme();
    setIsDarkMode(savedTheme);
    
    const checkKey = async () => {
      // Check if we are in the AI Studio environment
      if (window.aistudio) {
        const hasKey = await window.aistudio.hasSelectedApiKey();
        if (!hasKey) {
          setNeedsKey(true);
        }
      } else if (!process.env.API_KEY) {
        // Fallback for local development if not provided
        setNeedsKey(true);
      }
      setInitializing(false);
    };
    
    checkKey();
  }, []);

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    DB.setTheme(isDarkMode);
  }, [isDarkMode]);

  useEffect(() => {
    if (!user || selectedPlan || activeQuizChapter || selectedChapter || needsKey) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
  }, [user, selectedPlan, activeQuizChapter, selectedChapter, needsKey]);

  const handleLogin = (userData: User) => {
    setUser(userData);
  };

  const handleLogout = () => {
    DB.logout();
    setUser(null);
  };

  const handleSelectKey = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      // Assume success after dialog interaction to allow app flow
      setNeedsKey(false);
    }
  };

  const toggleDarkMode = () => setIsDarkMode(!isDarkMode);

  if (initializing) return (
    <div className="fixed inset-0 bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
      <div className="w-12 h-12 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
    </div>
  );

  if (needsKey) {
    return (
      <div className="fixed inset-0 z-[300] bg-emerald-950 flex flex-col items-center justify-center p-6 text-center text-white">
        <div className="w-24 h-24 bg-white/10 rounded-[2.5rem] flex items-center justify-center text-5xl mb-8 backdrop-blur-xl border border-white/20">🔑</div>
        <h2 className="text-4xl font-black mb-4 uppercase tracking-tight">Access Required</h2>
        <p className="text-emerald-100/70 max-w-md mb-10 font-medium leading-relaxed">
          To generate dynamic NEET questions using Google Gemini, you must select an API key from a paid GCP project. 
          <br/><br/>
          <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-emerald-400 underline font-bold">Read about Gemini API Billing</a>
        </p>
        <button 
          onClick={handleSelectKey}
          className="px-12 py-5 bg-white text-emerald-900 rounded-[1.5rem] font-black text-xl hover:bg-emerald-50 transition shadow-2xl shadow-black/20 uppercase tracking-widest"
        >
          Select API Key
        </button>
      </div>
    );
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="relative min-h-screen bg-slate-50 dark:bg-slate-950 transition-colors duration-300">
      <Navigation 
        user={user} 
        onLogout={handleLogout} 
        isDarkMode={isDarkMode} 
        onToggleDarkMode={toggleDarkMode} 
      />
      
      <main>
        <Hero />
        <PracticeSection onSelectChapter={(ch, mode) => { setQuizMode(mode); setSelectedChapter(ch); }} user={user} />
        {selectedChapter && (
          <TestDetails 
            chapter={selectedChapter} 
            onClose={() => setSelectedChapter(null)}
            onStartQuiz={(marks) => { setLastMarks(marks); setActiveQuizChapter(selectedChapter); setSelectedChapter(null); }}
            mode={quizMode}
          />
        )}
        {activeQuizChapter && (
          <QuizEngine 
            chapter={activeQuizChapter}
            onClose={() => setActiveQuizChapter(null)}
            mode={quizMode}
            lastMarks={lastMarks}
          />
        )}
        <Pricing onSubscribe={setSelectedPlan} />
        {selectedPlan && (
          <PaymentOverlay 
            plan={selectedPlan} 
            onClose={() => setSelectedPlan(null)} 
            onSuccess={() => { setUser({ ...user, isSubscribed: true }); DB.saveUser({ ...user, isSubscribed: true }); setSelectedPlan(null); }}
          />
        )}
        <Footer />
      </main>
    </div>
  );
};

export default App;
