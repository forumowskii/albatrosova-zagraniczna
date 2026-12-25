import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Settings as SettingsIcon, Wrench, Shield, Lock, Eye, EyeOff, AlertTriangle } from 'lucide-react';

interface MaintenanceScreenProps {
  language?: 'pl' | 'en' | 'cs';
  estimatedReturnTime?: string;
  onAdminLogin: (password: string) => Promise<boolean>;
}

export default function MaintenanceScreen({
  language = 'pl',
  estimatedReturnTime = '',
  onAdminLogin
}: MaintenanceScreenProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  const t = (key: string) => {
    const dict: Record<string, Record<string, string>> = {
      pl: {
        title: 'Prace Konserwacyjne i Deweloperskie',
        subtitle: 'Aplikacja jest obecnie niedostępna z powodu zaplanowanych prac technicznych oraz aktualizacji oprogramowania.',
        returnTime: 'Szacowany czas powrotu',
        returnSoon: 'Już wkrótce',
        adminLink: 'Konsola Administratora',
        passwordPlaceholder: 'Wprowadź hasło administratora',
        loginBtn: 'Zaloguj się',
        cancelBtn: 'Anuluj',
        errorMsg: 'Nieprawidłowe hasło.',
        badge: 'Tryb Deweloperski',
        workInProgress: 'Trwają prace programistyczne...'
      },
      en: {
        title: 'System Maintenance & Development',
        subtitle: 'The application is temporarily offline due to scheduled technical work and software updates.',
        returnTime: 'Estimated return time',
        returnSoon: 'Coming soon',
        adminLink: 'Administrator Console',
        passwordPlaceholder: 'Enter administrator password',
        loginBtn: 'Sign In',
        cancelBtn: 'Cancel',
        errorMsg: 'Incorrect password.',
        badge: 'Developer Mode',
        workInProgress: 'Software deployment in progress...'
      },
      cs: {
        title: 'Systémová údržba a vývoj',
        subtitle: 'Aplikace je dočasně nedostupná z důvodu plánovaných technických prací a aktualizací softwaru.',
        returnTime: 'Předpokládaný čas návratu',
        returnSoon: 'Již brzy',
        adminLink: 'Administrátorská konzole',
        passwordPlaceholder: 'Zadejte administrátorské heslo',
        loginBtn: 'Přihlásit se',
        cancelBtn: 'Zrušit',
        errorMsg: 'Nesprávné heslo.',
        badge: 'Vývojářský režim',
        workInProgress: 'Probíhá nasazování softwaru...'
      }
    };
    return dict[language]?.[key] || dict['pl']?.[key] || key;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const success = await onAdminLogin(password);
    if (!success) {
      setError(true);
    } else {
      setError(false);
      setPassword('');
    }
  };

  return (
    <div className="fixed inset-0 w-full h-full bg-[#0B0F19] text-slate-100 flex flex-col justify-between overflow-hidden font-sans z-[99999]">
      
      {/* Top repeating blue & white diagonal warning stripes */}
      <div className="relative w-full h-6 shrink-0 shadow-lg z-10 flex items-center overflow-hidden">
        <div 
          className="absolute inset-0 w-[200%] h-full animate-[marquee_20s_linear_infinite]"
          style={{
            backgroundImage: 'repeating-linear-gradient(45deg, #2563eb, #2563eb 15px, #ffffff 15px, #ffffff 30px)',
            backgroundSize: '42px 42px'
          }}
        />
        <div className="absolute inset-0 bg-blue-600/10 mix-blend-overlay" />
      </div>

      {/* Main Content Body */}
      <div className="flex-1 flex flex-col items-center justify-center p-6 relative">
        
        {/* Subtle glowing ambient spots */}
        <div className="absolute w-[400px] h-[400px] rounded-full bg-blue-600/10 blur-[120px] top-1/4 left-1/4 pointer-events-none select-none" />
        <div className="absolute w-[300px] h-[300px] rounded-full bg-indigo-500/5 blur-[100px] bottom-1/4 right-1/4 pointer-events-none select-none" />

        <div className="w-full max-w-lg text-center z-20 space-y-8">
          
          {/* Tryb Deweloperski Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-black uppercase tracking-widest animate-pulse shadow-lg shadow-blue-950/20">
            <Wrench className="h-4 w-4 shrink-0 text-blue-400" />
            <span>{t('badge')}</span>
          </div>

          {/* Masterfully Synchronized Engaging Gear Train (Zębatki) */}
          <div className="flex justify-center items-center h-32 select-none pointer-events-none my-4">
            <div className="relative flex items-center justify-center">
              {/* Large Gear (Base) */}
              <div className="text-blue-600 drop-shadow-[0_0_15px_rgba(37,99,235,0.4)] animate-[spin_30s_linear_infinite]">
                <SettingsIcon className="h-28 w-28 stroke-[1.2]" />
              </div>

              {/* Medium Gear (Locks into Large Gear) */}
              <div className="absolute text-blue-400 drop-shadow-[0_0_12px_rgba(96,165,250,0.3)] animate-[spin_18s_linear_infinite_reverse] -top-12 -right-10">
                <SettingsIcon className="h-16 w-16 stroke-[1.4]" />
              </div>

              {/* Small Gear (Engaged on Left Side) */}
              <div className="absolute text-slate-400 drop-shadow-[0_0_8px_rgba(203,213,225,0.2)] animate-[spin_10s_linear_infinite] -bottom-4 -left-8">
                <SettingsIcon className="h-12 w-12 stroke-[1.6]" />
              </div>
            </div>
          </div>

          {/* Heading and description */}
          <div className="space-y-3">
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight leading-tight">
              {t('title')}
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
              {t('subtitle')}
            </p>
          </div>

          {/* Beautiful highlighted estimated return time card */}
          <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-md max-w-sm mx-auto shadow-xl">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block mb-1">
              {t('returnTime')}
            </span>
            <div className="text-xl md:text-2xl font-black text-blue-400 tracking-wide">
              {estimatedReturnTime ? estimatedReturnTime : t('returnSoon')}
            </div>
            
            <div className="flex items-center justify-center gap-1.5 mt-2.5 text-[10px] font-semibold text-slate-500">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-ping" />
              <span>{t('workInProgress')}</span>
            </div>
          </div>

          {/* Admin Login Panel toggle button */}
          <div className="pt-4">
            <AnimatePresence mode="wait">
              {!showLogin ? (
                <motion.button
                  key="login-trigger"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  onClick={() => setShowLogin(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white bg-slate-900/40 hover:bg-slate-900/80 border border-slate-800/60 hover:border-slate-700/80 transition-all cursor-pointer shadow-md"
                >
                  <Shield className="h-4 w-4 text-blue-500" />
                  <span>{t('adminLink')}</span>
                </motion.button>
              ) : (
                <motion.div
                  key="login-form-container"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ duration: 0.2 }}
                  className="bg-slate-900 border border-slate-800 p-5 rounded-2xl max-w-xs mx-auto shadow-2xl relative text-left"
                >
                  <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="flex items-center gap-2 mb-1.5 pb-2 border-b border-slate-800">
                      <Lock className="h-4 w-4 text-blue-500 animate-pulse" />
                      <span className="text-xs font-extrabold text-white uppercase tracking-wider">
                        {t('adminLink')}
                      </span>
                    </div>

                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        placeholder={t('passwordPlaceholder')}
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          setError(false);
                        }}
                        className={`w-full pl-3.5 pr-10 py-2 rounded-xl bg-slate-950 border text-xs text-white focus:outline-none transition-all ${
                          error 
                            ? 'border-rose-500 focus:border-rose-500 shadow-lg shadow-rose-950/20' 
                            : 'border-slate-800 focus:border-blue-500'
                        }`}
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>

                    {error && (
                      <p className="text-[10px] text-rose-400 font-semibold text-center mt-1">
                        {t('errorMsg')}
                      </p>
                    )}

                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          setShowLogin(false);
                          setPassword('');
                          setError(false);
                        }}
                        className="flex-1 py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-xl font-bold text-slate-300 transition-all cursor-pointer text-center"
                      >
                        {t('cancelBtn')}
                      </button>
                      <button
                        type="submit"
                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-500 text-white font-extrabold rounded-xl shadow-lg hover:shadow-blue-500/20 transition-all cursor-pointer text-center"
                      >
                        {t('loginBtn')}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

        </div>
      </div>

      {/* Bottom repeating blue & white diagonal warning stripes */}
      <div className="relative w-full h-6 shrink-0 shadow-lg z-10 flex items-center overflow-hidden">
        <div 
          className="absolute inset-0 w-[200%] h-full animate-[marquee_20s_linear_infinite_reverse]"
          style={{
            backgroundImage: 'repeating-linear-gradient(-45deg, #2563eb, #2563eb 15px, #ffffff 15px, #ffffff 30px)',
            backgroundSize: '42px 42px'
          }}
        />
        <div className="absolute inset-0 bg-blue-600/10 mix-blend-overlay" />
      </div>

      {/* Style overrides for marquee strip animation */}
      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
