
import React, { useState, useEffect, useRef } from 'react';
import { GoogleGenAI, Type } from "@google/genai";
import { Chapter, QuizQuestion, QuizSection } from '../types';
import { DB } from '../services/db';

interface QuizEngineProps {
  chapter: Chapter;
  onClose: () => void;
  mode: 'practice' | 'test';
  lastMarks: number;
}

const QuizEngine: React.FC<QuizEngineProps> = ({ chapter, onClose, mode, lastMarks }) => {
  const [status, setStatus] = useState<'connecting' | 'loading' | 'roadmap' | 'active' | 'error'>('connecting');
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [sections, setSections] = useState<QuizSection[]>([]);
  const [activeSectionIndex, setActiveSectionIndex] = useState(0);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [showResult, setShowResult] = useState(false);
  const [errorDetails, setErrorDetails] = useState<string>('');
  const [isKeyError, setIsKeyError] = useState(false);
  
  const aiRef = useRef<any>(null);

  const roadmapItems = [
    { title: "Foundation Check", icon: "🌱", desc: "Core NCERT basics & direct recall questions.", difficulty: lastMarks < 400 ? "Standard" : "Easy" },
    { title: "Conceptual Mastery", icon: "🧠", desc: "Application of formulas and multi-step logic.", difficulty: "Medium" },
    { title: "A&R Protocol", icon: "⚖️", desc: "Assertion & Reasoning - The NEET Rank-Maker.", difficulty: "NEET Level" },
    { title: "Visual Analysis", icon: "🔬", desc: "Diagrammatic & data-based critical thinking.", difficulty: "Hard" },
    { title: "Final Rank Booster", icon: "🚀", desc: "Previous year patterns & high-yield outliers.", difficulty: "Extreme" }
  ];

  useEffect(() => {
    const timer = setTimeout(() => {
      setStatus('loading');
      generateFirstSection();
    }, 1200);
    return () => clearTimeout(timer);
  }, [chapter]);

  const generateFirstSection = async () => {
    try {
      const apiKey = process.env.API_KEY;
      if (!apiKey) {
        throw new Error("API Key is missing. Please select your API key to proceed.");
      }

      // Create a fresh instance to ensure the latest API key from process.env is used
      const ai = new GoogleGenAI({ apiKey });
      aiRef.current = ai;

      const profile = lastMarks > 600 ? 'Expert' : lastMarks > 400 ? 'Standard' : 'Foundation';
      const prompt = `Generate 10 high-quality NEET-UG MCQs for chapter: "${chapter.name}". Section 1: Foundation. Student Profile: ${profile}. Provide 4 options, 1 correct index (0-3), and detailed DR MAM explanation. Output JSON array.`;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["question", "options", "correctAnswer", "explanation"]
            }
          }
        }
      });

      const data = JSON.parse(response.text || "[]");
      if (data.length === 0) throw new Error("Server generated empty question set. Retrying...");
      
      setSections([{ title: "Section 1: Foundation", questions: data }]);
      setStatus('roadmap'); 
    } catch (err: any) {
      console.error("Mastery Gen Error:", err);
      const msg = err.message || "Network Timeout";
      setErrorDetails(msg);
      // Determine if error is key-related
      setIsKeyError(
        msg.toLowerCase().includes("api key") || 
        msg.toLowerCase().includes("not found") || 
        msg.toLowerCase().includes("403") ||
        msg.toLowerCase().includes("credentials")
      );
      setStatus('error');
    }
  };

  const handleSelectKey = async () => {
    if (window.aistudio) {
      await window.aistudio.openSelectKey();
      setStatus('connecting');
      setTimeout(generateFirstSection, 1000); // Give a moment for the env var to update
    }
  };

  const handleNextSection = async () => {
    setStatus('loading');
    try {
      const idx = activeSectionIndex + 1;
      const roadmapInfo = roadmapItems[idx];
      const title = `Section ${idx + 1}: ${roadmapInfo.title}`;
      
      const prompt = `Generate 10 NEET MCQs for "${chapter.name}". ${title} (${roadmapInfo.desc}). Difficulty: ${roadmapInfo.difficulty}. Output JSON.`;

      const apiKey = process.env.API_KEY;
      const ai = new GoogleGenAI({ apiKey });

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.INTEGER },
                explanation: { type: Type.STRING }
              },
              required: ["question", "options", "correctAnswer", "explanation"]
            }
          }
        }
      });

      const data = JSON.parse(response.text || "[]");
      setSections(prev => [...prev, { title, questions: data }]);
      setActiveSectionIndex(idx);
      setCurrentQuestionIndex(0);
      setSelectedAnswer(null);
      setStatus('active');
    } catch (err) {
      setStatus('error');
    }
  };

  const handleAnswer = (idx: number) => {
    if (selectedAnswer !== null) return;
    setSelectedAnswer(idx);
    if (idx === sections[activeSectionIndex].questions[currentQuestionIndex].correctAnswer) {
      setScore(s => s + 1);
    }
  };

  const handleNext = () => {
    const isLastInSec = currentQuestionIndex === sections[activeSectionIndex].questions.length - 1;
    if (!isLastInSec) {
      setCurrentQuestionIndex(prev => prev + 1);
      setSelectedAnswer(null);
    } else {
      if (activeSectionIndex < 4) {
        handleNextSection();
      } else {
        DB.saveExamResult({
          chapterId: chapter.id,
          score: score,
          total: 50,
          timestamp: new Date().toISOString()
        });
        setShowResult(true);
      }
    }
  };

  const ButtonPoints = () => (
    <>
      <div className="absolute top-2 left-2 w-1 h-1 bg-current opacity-30 rounded-full"></div>
      <div className="absolute top-2 right-2 w-1 h-1 bg-current opacity-30 rounded-full"></div>
      <div className="absolute bottom-2 left-2 w-1 h-1 bg-current opacity-30 rounded-full"></div>
      <div className="absolute bottom-2 right-2 w-1 h-1 bg-current opacity-30 rounded-full"></div>
    </>
  );

  if (status === 'connecting' || status === 'loading') {
    return (
      <div className="fixed inset-0 z-[150] bg-slate-900 dark:bg-black flex flex-col items-center justify-center p-10 text-center transition-colors">
        <button 
          onClick={() => onClose()} 
          className="absolute top-8 right-8 text-white/40 hover:text-white transition-all uppercase text-[10px] font-black tracking-widest flex items-center gap-2"
        >
          Cancel Link ✕
        </button>
        <div className="relative mb-12">
          <div className="w-24 h-24 border-4 border-emerald-500/20 border-t-emerald-500 rounded-full animate-spin"></div>
          <div className="absolute inset-0 flex items-center justify-center">
             <span className="text-2xl animate-pulse">🩺</span>
          </div>
        </div>
        <h2 className="text-emerald-400 font-black text-2xl tracking-widest uppercase mb-4">
          {status === 'connecting' ? 'Establishing Secure Link...' : 'Generating Dynamic Sections...'}
        </h2>
        <div className="bg-emerald-950/40 px-6 py-2 rounded-full border border-emerald-900/50">
           <p className="text-emerald-500/80 text-[10px] font-bold mono uppercase tracking-widest animate-pulse">
             Current Rank Profile: {lastMarks} Marks • Adaptive Mode
           </p>
        </div>
      </div>
    );
  }

  if (status === 'roadmap') {
    return (
      <div className="fixed inset-0 z-[150] bg-slate-900 dark:bg-black overflow-y-auto p-6 md:p-12 transition-colors">
        <div className="max-w-5xl mx-auto py-12">
          <div className="flex justify-between items-start mb-16">
            <button 
              onClick={() => onClose()}
              className="px-6 py-3 bg-white/5 border border-white/10 rounded-2xl text-white/50 hover:text-white hover:bg-white/10 transition-all text-[10px] font-black uppercase tracking-widest flex items-center gap-2"
            >
              ← Back to Dashboard
            </button>
            <div className="text-right">
              <h2 className="text-emerald-400 font-black text-4xl mb-2 tracking-tighter">Exam Roadmap</h2>
              <p className="text-slate-400 font-bold uppercase text-[10px] tracking-[0.3em]">Module: {chapter.name}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4 mb-16">
            {roadmapItems.map((item, i) => (
              <div key={i} className="bg-white/5 border border-white/10 rounded-3xl p-6 relative overflow-hidden group hover:bg-white/10 transition-all">
                <div className="text-3xl mb-4">{item.icon}</div>
                <div className="text-[10px] font-black text-emerald-500 mb-2 uppercase tracking-widest">Section {i+1}</div>
                <h4 className="text-white font-black text-lg mb-3 leading-tight">{item.title}</h4>
                <p className="text-slate-500 text-xs font-medium leading-relaxed mb-6">{item.desc}</p>
                <div className="bg-slate-800 text-[9px] font-black text-slate-300 px-3 py-1 rounded-full inline-block uppercase tracking-tighter">
                  {item.difficulty}
                </div>
                {i === 0 && <div className="absolute top-0 right-0 bg-emerald-500 text-white text-[9px] font-black px-3 py-1 rounded-bl-xl">ACTIVE</div>}
              </div>
            ))}
          </div>

          <div className="flex justify-center">
            <button 
              onClick={() => setStatus('active')}
              className="group relative px-20 py-6 bg-emerald-600 text-white rounded-[2rem] font-black text-xl hover:bg-emerald-700 transition shadow-2xl shadow-emerald-500/20 uppercase tracking-[0.2em]"
            >
              <ButtonPoints />
              Begin Mastery Test
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="fixed inset-0 z-[150] bg-slate-900 dark:bg-black flex flex-col items-center justify-center p-10 text-center transition-colors">
        <div className="w-24 h-24 bg-red-500/10 rounded-full flex items-center justify-center text-5xl mb-8">⚠️</div>
        <h2 className="text-white font-black text-3xl mb-4">Exam Server Sync Failed</h2>
        <p className="text-slate-400 max-w-md mb-10 font-medium leading-relaxed">
          The Mastery Server encountered an error: <code className="text-red-400 block mt-2 p-3 bg-black/30 rounded-lg text-xs break-all">{errorDetails}</code>
        </p>
        <div className="flex flex-col sm:flex-row gap-4">
          <button onClick={onClose} className="relative px-10 py-4 bg-slate-800 text-white rounded-2xl font-black uppercase text-xs tracking-widest min-w-[180px]">
            <ButtonPoints />
            Abort Session
          </button>
          {isKeyError ? (
            <button onClick={handleSelectKey} className="relative px-10 py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase text-xs tracking-widest min-w-[180px]">
              <ButtonPoints />
              Select API Key
            </button>
          ) : (
            <button onClick={() => { setStatus('connecting'); generateFirstSection(); }} className="relative px-10 py-4 bg-emerald-600 text-white rounded-2xl font-black uppercase text-xs tracking-widest min-w-[180px]">
              <ButtonPoints />
              Retry Connection
            </button>
          )}
        </div>
      </div>
    );
  }

  if (showResult) {
    const percentage = (score / 50) * 100;
    return (
      <div className="fixed inset-0 z-[150] bg-emerald-950 dark:bg-black flex flex-col items-center justify-center p-8 overflow-y-auto transition-colors">
        <div className="max-w-2xl w-full bg-white dark:bg-slate-900 rounded-[4rem] p-16 text-center shadow-[0_40px_80px_-20px_rgba(0,0,0,0.5)] transition-colors">
          <div className="text-8xl mb-12">{percentage >= 80 ? '👑' : '📘'}</div>
          <h2 className="text-4xl font-black text-slate-900 dark:text-slate-50 mb-2 tracking-tight">Examination Summary</h2>
          <p className="text-slate-400 dark:text-slate-500 font-bold text-sm uppercase tracking-widest mb-12">Portal Result ID: {Math.random().toString(36).substr(2, 6).toUpperCase()}</p>
          
          <div className="grid grid-cols-2 gap-8 mb-16">
            <div className="bg-slate-50 dark:bg-slate-800 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 transition-colors">
              <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Correct Answers</div>
              <div className="text-5xl font-black text-emerald-600 dark:text-emerald-400">{score}<span className="text-2xl text-slate-300 dark:text-slate-600">/50</span></div>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 p-8 rounded-[2.5rem] border border-slate-100 dark:border-slate-700 transition-colors">
              <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-3">Mastery Level</div>
              <div className="text-4xl font-black text-slate-900 dark:text-slate-50">{Math.round(percentage)}%</div>
            </div>
          </div>

          <div className="space-y-4">
             <button onClick={onClose} className="relative w-full py-6 bg-emerald-600 text-white rounded-[1.5rem] font-black text-xl shadow-2xl shadow-emerald-200 dark:shadow-emerald-900/40 uppercase tracking-widest neo-button">
               <ButtonPoints />
               Back to Dashboard
             </button>
          </div>
        </div>
      </div>
    );
  }

  const currentSec = sections[activeSectionIndex];
  const currentQ = currentSec.questions[currentQuestionIndex];
  const qNum = (activeSectionIndex * 10) + currentQuestionIndex + 1;

  return (
    <div className="fixed inset-0 z-[150] bg-slate-50 dark:bg-slate-950 flex flex-col transition-colors">
      {/* Quiz Header */}
      <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-8 md:px-16 py-8 flex justify-between items-center shadow-md transition-colors">
        <div className="flex items-center gap-6">
           <button 
             onClick={() => setShowExitConfirm(true)}
             className="bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 w-14 h-14 rounded-2xl flex items-center justify-center text-2xl hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-500 transition-colors shadow-sm font-black relative group"
           >
             <ButtonPoints />
             <span className="text-xl">←</span>
             <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 scale-0 group-hover:scale-100 transition-transform bg-gray-900 dark:bg-white text-white dark:text-black text-[8px] px-2 py-1 rounded-md uppercase whitespace-nowrap">Quit Session</span>
           </button>
           <div className="bg-emerald-600 text-white w-14 h-14 rounded-2xl flex items-center justify-center text-2xl shadow-lg shadow-emerald-100 dark:shadow-emerald-900/30 font-black relative">
             <ButtonPoints />
             {activeSectionIndex + 1}
           </div>
           <div>
              <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 uppercase tracking-widest block mb-1">{currentSec.title}</span>
              <h3 className="font-extrabold text-slate-900 dark:text-slate-100 text-xl md:text-2xl truncate max-w-[250px] md:max-w-md">{chapter.name}</h3>
           </div>
        </div>
        <div className="flex flex-col items-end">
           <div className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest mb-1">Session Progress</div>
           <div className="text-3xl font-black text-emerald-700 dark:text-emerald-400 tracking-tighter mono">
             {qNum.toString().padStart(2, '0')} <span className="text-slate-300 dark:text-slate-700">/</span> 50
           </div>
        </div>
      </div>

      {/* Question Content */}
      <div className="flex-1 overflow-y-auto p-6 md:p-20 bg-slate-50 dark:bg-slate-950 transition-colors">
        <div className="max-w-4xl mx-auto">
          <div className="bg-white dark:bg-slate-900 p-10 md:p-16 rounded-[3rem] shadow-2xl border border-white dark:border-slate-800 mb-10 relative overflow-hidden transition-colors">
            <div className="absolute top-0 left-0 w-2 h-full bg-emerald-500"></div>
            <h4 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-slate-100 leading-tight mb-16 tracking-tight">
              {currentQ.question}
            </h4>
            
            <div className="grid grid-cols-1 gap-5">
              {currentQ.options.map((opt, idx) => (
                <button 
                  key={idx} 
                  onClick={() => handleAnswer(idx)} 
                  className={`relative w-full p-6 md:p-8 rounded-[2rem] border-2 text-left transition-all flex items-center gap-6 md:gap-8 neo-button ${
                    selectedAnswer === null 
                      ? 'border-slate-50 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 hover:border-emerald-200 dark:hover:border-emerald-900 hover:bg-emerald-50 dark:hover:bg-emerald-900/10' 
                      : idx === currentQ.correctAnswer 
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-900 dark:text-emerald-400' 
                        : selectedAnswer === idx 
                          ? 'border-red-500 bg-red-50 dark:bg-red-900/20 text-red-900 dark:text-red-400' 
                          : 'border-slate-50 dark:border-slate-800 text-slate-300 dark:text-slate-700 opacity-60'
                  }`}
                >
                  <ButtonPoints />
                  <span className={`w-12 h-12 md:w-14 md:h-14 rounded-2xl flex items-center justify-center font-black text-lg md:text-xl transition-all ${
                    selectedAnswer === idx ? 'bg-current text-white' : 'bg-white dark:bg-slate-700 shadow-sm border border-slate-100 dark:border-slate-600 dark:text-slate-300'
                  }`}>
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span className="font-bold text-lg md:text-xl leading-tight">{opt}</span>
                </button>
              ))}
            </div>
          </div>

          {selectedAnswer !== null && (
            <div className="bg-white dark:bg-slate-900 p-10 rounded-[2.5rem] border border-emerald-100 dark:border-emerald-900/30 shadow-xl animate-in fade-in slide-in-from-top-4 transition-colors">
               <div className="flex items-center gap-3 mb-4">
                  <span className="bg-emerald-600 text-white px-3 py-1 rounded-lg text-[10px] font-black uppercase tracking-widest">Analysis</span>
                  <span className="text-[10px] font-black text-slate-400 dark:text-slate-500 uppercase tracking-widest">Provided by DR MAM Expert Engine</span>
               </div>
               <p className="text-slate-600 dark:text-slate-400 text-lg md:text-xl font-bold leading-relaxed italic">{currentQ.explanation}</p>
            </div>
          )}
        </div>
      </div>

      {/* Sticky Footer Action */}
      <div className="p-8 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 flex justify-center shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.1)] transition-colors">
        <button 
          onClick={handleNext} 
          disabled={selectedAnswer === null} 
          className={`relative w-full max-w-4xl py-6 rounded-[1.5rem] font-black text-xl transition-all shadow-2xl uppercase tracking-widest neo-button ${
            selectedAnswer !== null 
              ? 'bg-emerald-600 text-white shadow-emerald-200 dark:shadow-emerald-900/40' 
              : 'bg-slate-100 dark:bg-slate-800 text-slate-300 dark:text-slate-600 cursor-not-allowed'
          }`}
        >
          <ButtonPoints />
          {qNum === 50 ? 'Submit Final Paper' : 'Save & Next Question'}
        </button>
      </div>

      {/* Exit Confirmation Modal */}
      {showExitConfirm && (
        <div className="fixed inset-0 z-[200] bg-slate-900/80 dark:bg-black/90 backdrop-blur-md flex items-center justify-center p-6">
          <div className="bg-white dark:bg-slate-900 rounded-[3rem] p-12 max-w-md w-full text-center shadow-2xl animate-in zoom-in-95 transition-colors">
             <div className="text-5xl mb-6">🚪</div>
             <h3 className="text-3xl font-black text-slate-900 dark:text-slate-100 mb-4 leading-tight">Quit Practice Session?</h3>
             <p className="text-slate-500 dark:text-slate-400 font-medium mb-10 leading-relaxed">
               Your progress in <span className="font-bold text-slate-900 dark:text-slate-100">{currentSec.title}</span> will be lost. Are you sure you want to go back to the dashboard?
             </p>
             <div className="flex flex-col gap-3">
                <button 
                  onClick={() => setShowExitConfirm(false)}
                  className="relative w-full py-5 bg-emerald-600 text-white rounded-2xl font-black uppercase tracking-widest text-sm shadow-xl shadow-emerald-100 dark:shadow-emerald-900/30"
                >
                  <ButtonPoints />
                  No, Continue Test
                </button>
                <button 
                  onClick={() => onClose()}
                  className="w-full py-5 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 rounded-2xl font-black uppercase tracking-widest text-sm hover:bg-red-50 dark:hover:bg-red-950 hover:text-red-600 transition-colors"
                >
                  Yes, Exit Now
                </button>
             </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default QuizEngine;
