
import React, { useState, useEffect, useRef } from 'react';
import { VoiceOption, VoiceGender, VoiceStyle, GenerationStatus } from './types';
import { VOICE_OPTIONS, MAX_WORDS } from './constants';
import { geminiVoiceService } from './services/geminiService';
import { audioBufferToWav, fileToBase64 } from './services/audioService';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'tts' | 'v2v'>('tts');
  const [text, setText] = useState('');
  const [selectedVoice, setSelectedVoice] = useState<VoiceOption>(VOICE_OPTIONS[0]);
  const [speed, setSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [showCopyTooltip, setShowCopyTooltip] = useState(false);
  
  const [previewingId, setPreviewingId] = useState<string | null>(null);
  const [loadingPreviews, setLoadingPreviews] = useState<Set<string>>(new Set());
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewCache = useRef<Map<string, string>>(new Map());

  const [status, setStatus] = useState<GenerationStatus>({
    loading: false,
    progress: 0,
    error: null,
    audioUrl: null,
  });

  const audioRef = useRef<HTMLAudioElement>(null);

  // Removed the useEffect that was pre-generating all voice previews on load.
  // This was causing 429 Resource Exhausted errors because it hit the API rate limit immediately.
  // Previews are now lazy-loaded in the handlePreview function below.

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [isDarkMode]);

  const simulateProgress = (start: number, end: number, duration: number) => {
    let current = start;
    const step = (end - start) / (duration / 100);
    const interval = setInterval(() => {
      current += step;
      if (current >= end) {
        clearInterval(interval);
        setStatus(prev => ({ ...prev, progress: end }));
      } else {
        setStatus(prev => ({ ...prev, progress: Math.floor(current) }));
      }
    }, 100);
    return interval;
  };

  const playFromUrl = (url: string, voiceId: string) => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = url;
      previewAudioRef.current.play();
      previewAudioRef.current.onended = () => setPreviewingId(null);
    } else {
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      audio.play();
      audio.onended = () => setPreviewingId(null);
    }
    setPreviewingId(voiceId);
  };

  const handlePreview = async (e: React.MouseEvent, voice: VoiceOption) => {
    e.stopPropagation(); 
    if (previewingId === voice.id) {
      previewAudioRef.current?.pause();
      setPreviewingId(null);
      return;
    }

    // Check if we already have this preview cached
    if (previewCache.current.has(voice.id)) {
      playFromUrl(previewCache.current.get(voice.id)!, voice.id);
      return;
    }

    // Generate preview on-demand
    setLoadingPreviews(prev => new Set(prev).add(voice.id));
    try {
      const previewText = `Hi, I am ${voice.name.split(' ')[0]}. I offer studio quality narration.`;
      const audioBuffer = await geminiVoiceService.generateTTS(previewText, voice, 1.0, 1.0);
      const wavBlob = audioBufferToWav(audioBuffer);
      const url = URL.createObjectURL(wavBlob);
      previewCache.current.set(voice.id, url);
      playFromUrl(url, voice.id);
    } catch (err: any) {
      console.error("Preview failed", err);
      // If it's a quota error, we might want to alert the user
      if (err.message?.includes('429') || err.message?.includes('quota')) {
        alert("API Rate limit reached. Please wait a minute before trying another preview.");
      }
    } finally {
      setLoadingPreviews(prev => {
        const next = new Set(prev);
        next.delete(voice.id);
        return next;
      });
    }
  };

  const handleGenerate = async () => {
    if (activeTab === 'tts' && !text.trim()) return;
    if (activeTab === 'v2v' && !uploadedFile) return;
    setStatus({ loading: true, progress: 5, error: null, audioUrl: null });
    const duration = activeTab === 'tts' ? Math.max(3000, text.length * 1.5) : 5000;
    const progressInterval = simulateProgress(5, 95, duration);
    try {
      let audioBuffer: AudioBuffer;
      if (activeTab === 'tts') {
        audioBuffer = await geminiVoiceService.generateTTS(text, selectedVoice, speed, pitch);
      } else {
        const base64 = await fileToBase64(uploadedFile!);
        audioBuffer = await geminiVoiceService.convertVoice(base64, selectedVoice);
      }
      clearInterval(progressInterval);
      const wavBlob = audioBufferToWav(audioBuffer);
      const url = URL.createObjectURL(wavBlob);
      setStatus({ loading: false, progress: 100, error: null, audioUrl: url });
    } catch (err: any) {
      clearInterval(progressInterval);
      let errorMsg = err.message || 'Generation failed.';
      if (errorMsg.includes('429') || errorMsg.includes('quota')) {
        errorMsg = "Rate limit exceeded. Please wait a moment or check your API quota.";
      }
      setStatus({ loading: false, progress: 0, error: errorMsg, audioUrl: null });
    }
  };

  const copyPageLink = () => {
    navigator.clipboard.writeText(window.location.href);
    setShowCopyTooltip(true);
    setTimeout(() => setShowCopyTooltip(false), 2000);
  };

  const wordCount = text.trim().split(/\s+/).filter(x => x.length > 0).length;
  const isOverLimit = wordCount > MAX_WORDS;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-[#080808] text-gray-900 dark:text-gray-100 transition-colors duration-300">
      {/* HEADER */}
      <header className="sticky top-0 z-50 border-b border-gray-200 dark:border-white/5 bg-white/80 dark:bg-[#080808]/80 backdrop-blur-xl">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-4 group cursor-pointer">
            <div className="w-12 h-12 gradient-bg rounded-2xl flex items-center justify-center text-white text-2xl font-black shadow-2xl shadow-indigo-500/30 group-hover:scale-105 transition-transform">
              MB
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight leading-none group-hover:text-indigo-500 transition-colors">
                MALIK BABAR
              </h1>
              <p className="text-[10px] font-bold text-indigo-500 tracking-[0.2em] uppercase mt-1">Unlimited AI Studio</p>
            </div>
          </div>

          <nav className="flex items-center gap-4 md:gap-6">
            <div className="hidden md:flex gap-8">
              <a href="#features" className="text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-indigo-500 transition-colors">Features</a>
              <a href="#pricing" className="text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-indigo-500 transition-colors">Pricing</a>
              <a href="#contact" className="text-sm font-bold uppercase tracking-widest text-gray-500 hover:text-indigo-500 transition-colors">Contact</a>
            </div>
            <div className="h-6 w-px bg-gray-200 dark:bg-white/10 hidden md:block"></div>
            
            <div className="relative">
              <button 
                onClick={copyPageLink}
                className="p-3 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-500/20 transition-all flex items-center gap-2 font-black text-[10px] tracking-widest uppercase"
              >
                <i className="fas fa-share-nodes"></i> <span className="hidden sm:inline">Share App</span>
              </button>
              {showCopyTooltip && (
                <div className="absolute top-full mt-2 left-1/2 -translate-x-1/2 px-4 py-2 bg-indigo-600 text-white text-[10px] font-black rounded-lg shadow-xl animate-bounce">
                  LINK COPIED!
                </div>
              )}
            </div>

            <button 
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-3 rounded-xl bg-gray-100 dark:bg-white/5 hover:bg-gray-200 dark:hover:bg-white/10 transition-all"
            >
              {isDarkMode ? <i className="fas fa-sun text-yellow-400"></i> : <i className="fas fa-moon text-indigo-600"></i>}
            </button>
          </nav>
        </div>
      </header>

      {/* HERO SECTION */}
      <section className="pt-16 pb-8 px-6 text-center max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-indigo-500/10 text-indigo-500 text-[10px] font-black tracking-[0.2em] uppercase mb-6 animate-pulse">
          <i className="fas fa-bolt"></i> Next-Gen Neural Voice Studio
        </div>
        <h2 className="text-4xl md:text-6xl font-black mb-6 tracking-tight italic">
          Unlimited AI Voices For <span className="text-indigo-500">Global Creators.</span>
        </h2>
        <p className="text-gray-500 dark:text-gray-400 text-lg font-medium max-w-2xl mx-auto uppercase tracking-wide text-xs">
          Studio-quality American narration. 100% human-like. No robotic artifacts. Free for commercial use.
        </p>
      </section>

      {/* MAIN APP AREA */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8 flex flex-col lg:flex-row gap-8">
        <div className="flex-1 flex flex-col gap-6">
          <div className="flex p-1.5 bg-gray-200/50 dark:bg-white/5 rounded-2xl w-fit backdrop-blur-sm self-center lg:self-start">
            <button onClick={() => setActiveTab('tts')} className={`px-8 py-3 rounded-xl text-xs font-black tracking-widest transition-all flex items-center gap-3 ${activeTab === 'tts' ? 'bg-white dark:bg-indigo-600 shadow-xl text-indigo-600 dark:text-white' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}>
              <i className="fas fa-keyboard"></i> TEXT TO SPEECH
            </button>
            <button onClick={() => setActiveTab('v2v')} className={`px-8 py-3 rounded-xl text-xs font-black tracking-widest transition-all flex items-center gap-3 ${activeTab === 'v2v' ? 'bg-white dark:bg-indigo-600 shadow-xl text-indigo-600 dark:text-white' : 'text-gray-500 hover:text-gray-900 dark:hover:text-white'}`}>
              <i className="fas fa-microphone-lines"></i> VOICE CHANGER
            </button>
          </div>

          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-white/5 rounded-[2.5rem] shadow-2xl overflow-hidden transition-all flex flex-col h-[520px] ring-1 ring-black/5 dark:ring-white/5">
            {activeTab === 'tts' ? (
              <>
                <textarea
                  className="flex-1 p-10 bg-transparent outline-none resize-none custom-scrollbar text-xl leading-relaxed font-medium placeholder:text-gray-300 dark:placeholder:text-gray-800"
                  placeholder="Paste your script here... Studio quality narration awaits."
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <div className="px-8 py-6 border-t border-gray-100 dark:border-white/5 flex justify-between items-center bg-gray-50/50 dark:bg-white/[0.01]">
                  <div className={`text-[10px] font-black tracking-widest uppercase px-4 py-2 rounded-full flex items-center gap-2 ${isOverLimit ? 'bg-red-500/10 text-red-500' : 'bg-indigo-500/10 text-indigo-500'}`}>
                    <div className={`w-1.5 h-1.5 rounded-full ${isOverLimit ? 'bg-red-500 animate-pulse' : 'bg-indigo-500'}`}></div>
                    {wordCount.toLocaleString()} / {MAX_WORDS.toLocaleString()} WORDS
                  </div>
                  <button onClick={() => setText('')} className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-400 hover:bg-red-500/10 hover:text-red-500 transition-all"><i className="fas fa-trash-can"></i></button>
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-12 text-center">
                <div className="w-24 h-24 bg-indigo-500/10 text-indigo-500 rounded-3xl flex items-center justify-center mb-6 text-4xl shadow-inner border border-indigo-500/20"><i className="fas fa-cloud-arrow-up"></i></div>
                <h3 className="text-2xl font-black mb-3 italic tracking-tight uppercase">Upload Recording</h3>
                <p className="text-gray-500 dark:text-gray-400 mb-10 max-w-sm font-medium text-xs tracking-widest uppercase">Zero loss quality voice conversion powered by neural AI.</p>
                <input type="file" id="audio-upload" className="hidden" accept="audio/*" onChange={(e) => setUploadedFile(e.target.files?.[0] || null)} />
                <label htmlFor="audio-upload" className="px-12 py-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black tracking-widest cursor-pointer transition-all shadow-xl shadow-indigo-600/30 hover:scale-[1.02] active:scale-95">
                  {uploadedFile ? uploadedFile.name : 'CHOOSE FILE'}
                </label>
              </div>
            )}
          </div>

          {(status.loading || status.audioUrl || status.error) && (
            <div className="bg-white dark:bg-[#111] border border-indigo-500/20 dark:border-white/5 rounded-[2.5rem] p-8 shadow-2xl transition-all animate-in fade-in slide-in-from-bottom-6 duration-500">
              {status.loading && (
                <div className="space-y-6">
                  <div className="flex justify-between items-center text-indigo-500">
                    <span className="font-black italic text-xs tracking-[0.2em]"><i className="fas fa-microchip animate-pulse mr-3"></i>SYNTHESIZING...</span>
                    <span className="font-mono font-bold text-2xl">{status.progress}%</span>
                  </div>
                  <div className="h-4 bg-gray-100 dark:bg-white/5 rounded-full overflow-hidden p-1">
                    <div className="h-full gradient-bg rounded-full transition-all duration-300 shadow-lg" style={{ width: `${status.progress}%` }} />
                  </div>
                </div>
              )}
              {status.error && (
                <div className="flex items-center gap-4 text-red-500 bg-red-500/5 p-6 rounded-2xl border border-red-500/20"><i className="fas fa-circle-exclamation text-xl"></i><span className="font-bold text-xs uppercase tracking-widest">{status.error}</span></div>
              )}
              {status.audioUrl && (
                <div className="flex flex-col gap-6">
                  <div className="flex items-center justify-between">
                    <h4 className="font-black italic text-indigo-500 tracking-tight text-xl uppercase">Master Audio File</h4>
                    <span className="px-4 py-1.5 bg-green-500/10 text-green-500 text-[10px] font-black rounded-full border border-green-500/10">HD 24KHZ</span>
                  </div>
                  <div className="flex flex-col md:flex-row items-center gap-6 bg-gray-50 dark:bg-white/[0.02] p-8 rounded-[2rem] border border-black/5 dark:border-white/5 shadow-inner">
                    <div className="flex-1 w-full"><audio ref={audioRef} src={status.audioUrl} controls className="w-full h-10 custom-audio-player" /></div>
                    <a href={status.audioUrl} download="malik-babar-voice.wav" className="px-10 py-5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl font-black flex items-center gap-3 transition-all shadow-xl shadow-indigo-600/30 hover:-translate-y-1 active:translate-y-0 uppercase tracking-widest italic text-xs">
                      <i className="fas fa-download"></i> Download WAV
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <aside className="lg:w-[400px] space-y-8">
          <div className="bg-white dark:bg-[#111] border border-gray-200 dark:border-white/5 rounded-[2.5rem] shadow-2xl p-8 sticky top-28 ring-1 ring-black/5 dark:ring-white/5">
            <h2 className="text-xl font-black mb-8 flex items-center gap-3 italic tracking-tight text-indigo-500">
              <i className="fas fa-microphone text-gray-500"></i> STUDIO VOICES
            </h2>

            <div className="space-y-4">
              {VOICE_OPTIONS.map(v => (
                <button
                  key={v.id}
                  onClick={() => setSelectedVoice(v)}
                  className={`group flex items-center gap-4 p-4 rounded-2xl border transition-all text-left relative overflow-hidden ${
                    selectedVoice.id === v.id 
                    ? 'border-indigo-500 bg-indigo-500/5 ring-1 ring-indigo-500 shadow-lg' 
                    : 'border-gray-100 dark:border-white/5 hover:border-indigo-500/30'
                  }`}
                >
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl transition-transform group-hover:scale-110 ${
                    v.gender === VoiceGender.MALE ? 'bg-blue-500/10 text-blue-500' : 'bg-pink-500/10 text-pink-500'
                  }`}>
                    {v.gender === VoiceGender.MALE ? <i className="fas fa-mars"></i> : <i className="fas fa-venus"></i>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-black text-xs truncate uppercase tracking-tight">{v.name}</p>
                    <p className="text-[9px] text-gray-400 font-bold truncate opacity-80 uppercase tracking-widest">{v.style.split(',')[0]}</p>
                  </div>
                  
                  <button
                    onClick={(e) => handlePreview(e, v)}
                    disabled={loadingPreviews.has(v.id)}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                      previewingId === v.id 
                      ? 'bg-indigo-500 text-white animate-pulse' 
                      : 'bg-gray-100 dark:bg-white/5 text-gray-400 hover:text-indigo-500 hover:bg-indigo-500/10'
                    }`}
                  >
                    {loadingPreviews.has(v.id) ? (
                      <i className="fas fa-circle-notch fa-spin text-xs"></i>
                    ) : (
                      <i className={`fas ${previewingId === v.id ? 'fa-stop' : 'fa-play text-[10px]'}`}></i>
                    )}
                  </button>

                  {selectedVoice.id === v.id && (
                    <div className="absolute top-2 right-2"><i className="fas fa-circle-check text-indigo-500 text-xs"></i></div>
                  )}
                </button>
              ))}
            </div>

            <div className="space-y-6 pt-8 mt-8 border-t border-gray-100 dark:border-white/5">
              <div className="space-y-4">
                <div className="flex justify-between items-center text-[10px] font-black text-gray-400 uppercase tracking-widest">
                  <span>Speed Control</span>
                  <span className="text-indigo-500 font-mono">{speed.toFixed(1)}x</span>
                </div>
                <input type="range" min="0.5" max="2.0" step="0.1" value={speed} onChange={(e) => setSpeed(parseFloat(e.target.value))} className="w-full accent-indigo-500 h-1.5 rounded-full appearance-none bg-gray-200 dark:bg-white/10 cursor-pointer" />
              </div>
              
              <button 
                onClick={handleGenerate}
                disabled={status.loading || (activeTab === 'tts' && (!text.trim() || isOverLimit)) || (activeTab === 'v2v' && !uploadedFile)}
                className="w-full py-6 gradient-bg text-white rounded-2xl font-black text-lg shadow-2xl shadow-indigo-600/30 hover:shadow-indigo-600/50 hover:-translate-y-1 active:translate-y-0 transition-all disabled:opacity-30 uppercase tracking-widest italic"
              >
                {status.loading ? 'SYNTHESIZING...' : 'RENDER VOICE'}
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* FEATURES SECTION */}
      <section id="features" className="py-24 bg-gray-100 dark:bg-[#0a0a0a]">
        <div className="max-w-7xl mx-auto px-6">
          <h3 className="text-3xl font-black text-center mb-16 italic tracking-tight uppercase">YouTube Automation Hero</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
            {[
              { icon: 'fa-microphone-alt', title: 'Studio Accents', desc: 'Native American voices only. Clear, precise, and human-like.' },
              { icon: 'fa-file-audio', title: 'Commercial Use', desc: '100% royalty-free. Perfect for YouTube and commercial ads.' },
              { icon: 'fa-infinity', title: 'Zero Limits', desc: 'Generate up to 20,000 words per session without restrictions.' }
            ].map((f, i) => (
              <div key={i} className="p-8 rounded-[2rem] bg-white dark:bg-[#111] border border-gray-200 dark:border-white/5 shadow-xl hover:-translate-y-2 transition-transform">
                <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 text-indigo-500 flex items-center justify-center text-2xl mb-6">
                  <i className={`fas ${f.icon}`}></i>
                </div>
                <h4 className="text-xl font-black mb-4 tracking-tight uppercase italic">{f.title}</h4>
                <p className="text-gray-500 dark:text-gray-400 font-medium leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRICING SECTION */}
      <section id="pricing" className="py-24">
        <div className="max-w-7xl mx-auto px-6 text-center">
          <h3 className="text-3xl font-black mb-16 italic tracking-tight uppercase">Lifetime Ownership</h3>
          <div className="max-w-md mx-auto p-12 rounded-[3rem] gradient-bg text-white shadow-2xl shadow-indigo-500/40 relative overflow-hidden group">
             <div className="absolute -top-10 -right-10 w-40 h-40 bg-white/10 rounded-full blur-3xl group-hover:scale-150 transition-transform"></div>
             <div className="text-[10px] font-black tracking-[0.3em] uppercase opacity-70 mb-4 italic">Exclusive Studio Access</div>
             <div className="text-6xl font-black mb-6 italic tracking-tighter">$0 <span className="text-lg opacity-50 uppercase tracking-widest">Free For Fans</span></div>
             <ul className="text-left space-y-4 mb-10 font-bold uppercase tracking-widest text-[10px]">
               <li><i className="fas fa-check mr-3"></i> 20,000 Words / Gen</li>
               <li><i className="fas fa-check mr-3"></i> 5 Premium Neural Voices</li>
               <li><i className="fas fa-check mr-3"></i> Commercial MP3/WAV Exports</li>
               <li><i className="fas fa-check mr-3"></i> Professional Voice Conversion</li>
             </ul>
             <button className="w-full py-5 bg-white text-indigo-600 rounded-2xl font-black text-xs tracking-widest uppercase shadow-xl hover:scale-105 transition-all">Get Started Now</button>
          </div>
        </div>
      </section>

      {/* CONTACT SECTION */}
      <section id="contact" className="py-24 bg-indigo-50 dark:bg-indigo-900/10 border-y border-indigo-100 dark:border-indigo-900/20">
        <div className="max-w-4xl mx-auto px-6 text-center">
          <h3 className="text-3xl font-black mb-8 italic tracking-tight uppercase text-indigo-600 dark:text-indigo-400">Official YouTube Automation Services</h3>
          <div className="bg-white dark:bg-[#111] p-10 rounded-[3rem] shadow-2xl border border-indigo-500/20">
            <p className="text-lg font-bold mb-8 uppercase tracking-widest text-gray-600 dark:text-gray-400">
              Want to rank on Google and YouTube? Let Malik Babar automate your success.
            </p>
            <div className="flex flex-col md:flex-row items-center justify-center gap-6">
              <a 
                href="https://wa.me/923000040891" 
                target="_blank" 
                rel="noopener noreferrer"
                className="flex items-center gap-4 px-10 py-5 bg-[#25D366] text-white rounded-2xl font-black text-sm tracking-widest uppercase shadow-xl hover:-translate-y-1 transition-all"
              >
                <i className="fab fa-whatsapp text-2xl"></i>
                Contact Malik Babar
              </a>
              <div className="flex flex-col items-center md:items-start">
                <span className="text-[10px] font-black uppercase text-gray-400 tracking-[0.2em] mb-1">WhatsApp Now</span>
                <span className="text-xl font-black text-indigo-500">0300 0040891</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-white dark:bg-[#080808] border-t border-gray-100 dark:border-white/5 py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 gradient-bg rounded-lg flex items-center justify-center text-white text-xs font-black">MB</div>
            <span className="font-black italic tracking-tighter text-sm uppercase">Malik Babar Voice Studio</span>
          </div>
          <div className="text-center">
            <p className="text-[11px] font-black text-indigo-500 uppercase tracking-widest mb-2 italic">
              SEARCH "MALIK BABAR VOICE GENERATOR" ON GOOGLE FOR OFFICIAL STUDIO
            </p>
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em]">
              Powered by AI | Created by Malik Babar | Contact: 03000040891
            </p>
          </div>
          <div className="flex gap-4">
             <a href="https://wa.me/923000040891" target="_blank" className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-white/5 flex items-center justify-center hover:text-[#25D366] transition-all"><i className="fab fa-whatsapp"></i></a>
             <button className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-white/5 flex items-center justify-center hover:text-indigo-500 transition-all"><i className="fab fa-youtube"></i></button>
             <button className="w-10 h-10 rounded-xl bg-gray-100 dark:bg-white/5 flex items-center justify-center hover:text-indigo-500 transition-all"><i className="fab fa-instagram"></i></button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
