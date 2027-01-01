"use client";

import AccountRecovery from '@/components/AccountRecovery';
import PreviewImage from 'next/image';
import { useState, useEffect, Suspense } from "react";
import { BaseAuthStore } from "pocketbase";
import pb from "@/lib/pocketbase";
import { codLipsa } from '@/lib/cont';
import { useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { loginMode, normalizeIdentity, type LoginMode } from '@/lib/loginIdentity';
import { Eye, EyeOff, Factory, ArrowRight } from "lucide-react";

function LoginContent() {

  const searchParams = useSearchParams();
  const { t } = useLanguage();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [appLogo, setAppLogo] = useState<string | null>(null);
  const [firma, setFirma] = useState("");
  
  // Datele din formular
  const [identity,setIdentity]=useState("");
  const [mode,setMode]=useState<LoginMode>();
  const [offline,setOffline]=useState(false);
  const label=mode==='local'?t('login_username'):mode==='legacy'?t('email'):t('login_identity');
  useEffect(()=>{
    const controller=new AbortController();
    const check=async()=>{
      try{
        const methods=await pb.collection('users').listAuthMethods({requestKey:null,signal:controller.signal});
        if(!controller.signal.aborted){ setMode(loginMode(methods.password.identityFields));setOffline(false); }
      }catch{if(!controller.signal.aborted)setOffline(true);}
    };
    const lost=()=>setOffline(true);
    void check();
    window.addEventListener('online',check);
    window.addEventListener('offline',lost);
    return ()=>{controller.abort();window.removeEventListener('online',check);window.removeEventListener('offline',lost);};
  },[]);
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [cereCod, setCereCod] = useState(false);

  // Identitatea firmei; o instalare nouă merge întâi la asistentul de configurare.
  useEffect(() => {
    let activ = true;
    const citeste = () => fetch('/api/identitate', { cache: 'no-store', signal: AbortSignal.timeout(10000) }).then(r => { if (!r.ok) throw Error(); return r.json(); }).then(date => {
      if (!activ) return;
      if (!date.configurat) return window.location.replace('/instalare');
      setFirma(date.firma); setAppLogo(date.sigla);
    }).catch(() => { if (activ) setTimeout(citeste, 3000); });
    void citeste();
    return () => { activ = false; };
  }, []);

 const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (loading) return;
    const data = new FormData(e.currentTarget);
    const username = normalizeIdentity(String(data.get('username') ?? ''));
    const secret = String(data.get('password') ?? '');
    if (!username || !secret) return setError(t('login_error_bad_credentials'));
    setLoading(true);
    setError("");

    try {
      try { localStorage.setItem("pb_remember_me", rememberMe ? "1" : "0"); } catch { /* Session only */ }
      const authData = await pb.collection("users").authWithPassword(username, secret, cereCod ? { body: { identity: username, password: secret, cod: String(data.get('cod') ?? '') } } : {});
      const session = new BaseAuthStore();
      session.loadFromCookie(document.cookie);
      if (!session.isValid || session.token !== authData.token) {
        setError(t('login_session_error'));
        return;
      }

      // 5. Redirect: pagina de start a userului dacă e setată și validă, altfel returnUrl sau /
      const ALLOWED_HOME_ROUTES = ['/', '/cereri', '/aprovizionare', '/logistica', '/comenzi', '/calendar', '/magazie', '/clienti', '/operator', '/hala', '/pontaj'];
      const userHome = authData?.record?.home_page;
      // Scurtăturile de raportare și codurile QR continuă acolo unde au fost deschise.
      const reportReturn = searchParams.get('returnUrl') || '';
      const target = /^(?:\/semnaleaza(?:\/[a-z0-9]{15})?|\/relevee|\/montaje|\/magazie\/adauga\?id=[a-z0-9]{15})$/.test(reportReturn) ? reportReturn : (userHome && ALLOWED_HOME_ROUTES.includes(userHome))
        ? userHome
        : (searchParams.get('returnUrl') || '/');
      window.location.replace(/^\/(?![\/\\])[^\\\u0000-\u001f]*$/.test(target) ? target : '/');

    } catch (err) {
      const lipsa = codLipsa(err);
      if (lipsa) { setCereCod(true); setError(lipsa === 'gresit' ? t('login_code_wrong') : ''); return; }
      const status = (err as {status?:number})?.status;
      setError(status===429?t('login_retry'):status===0?t('login_unreachable'):status===400?t('login_error_bad_credentials'):t('login_server_error') + (status ? ' (' + status + ')' : ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ui-login-canvas min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-indigo-50 to-slate-100 p-4">
      <div className="ui-login-card bg-white p-6 sm:p-9 rounded-3xl shadow-elevated max-w-md w-full border border-slate-200/80 transition-shadow duration-300 hover:shadow-xl">
        
        <div className="text-center mb-8 flex flex-col items-center">
          {appLogo ? (
              <PreviewImage unoptimized width={1024} height={768} loading="eager"
                src={appLogo} 
                alt="Logo App" 
                className="h-20 w-auto object-contain mb-4" 
              />
          ) : (
              <div className="mb-4 rounded-2xl bg-indigo-600 p-4 text-white shadow-lg shadow-indigo-200"><Factory size={30}/></div>
          )}
          
          <h1 className="text-2xl font-bold text-slate-800">{firma || t("login_title")}</h1>
          <p className="text-slate-400 text-xs mt-1 ">{t("login_subtitle")}</p>
        </div>

        {searchParams.get('parola')==='schimbata' && <p role="status" className="mb-4 text-sm text-emerald-700">Parolă schimbată. Autentifică-te din nou.</p>}
        {error && (
          <div role="alert" className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-6 border border-red-200 text-center font-medium ">
            {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label htmlFor="identity" className="block text-xs font-bold text-slate-600 mb-2 ml-1">{label}</label>
            <input 
              id="identity" name="username" type={mode==='legacy'?'email':'text'}
              autoCapitalize="none" spellCheck={false} autoComplete="username"
              required
              className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none transition-all duration-200 bg-slate-50/80 focus:bg-white"
              placeholder={mode==="legacy"?t("email_placeholder"):mode==="local"?"ion.popescu":t("login_example")}
              value={identity}
              onChange={(e) => { setIdentity(e.target.value); setCereCod(false); }}
            />
          </div>
          
          <div>
            <label htmlFor="password" className="block text-xs font-bold text-slate-600 mb-2 ml-1">{t("password")}</label>
            <div className="relative">
              <input 
                id="password" name="password" autoComplete="current-password" type={showPassword ? "text" : "password"}
                required
                className="w-full p-3 pr-12 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all bg-slate-50 focus:bg-white"
                placeholder={t("password_placeholder")}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-400 hover:text-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                title={showPassword ? "Ascunde parola" : "Arată parola"}
                aria-label={showPassword ? "Ascunde parola" : "Arată parola"}
              >
                {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
              </button>
            </div>
          </div>

          {cereCod && <div>
            <label htmlFor="cod" className="block text-xs font-bold text-slate-600 mb-2 ml-1">{t('login_code')}</label>
            <input id="cod" name="cod" autoFocus required autoComplete="one-time-code" maxLength={12} className="w-full rounded-xl border border-slate-300 bg-white p-3 text-center font-mono text-xl tracking-widest outline-none focus:ring-2 focus:ring-blue-500"/>
            <p className="ml-1 mt-1.5 text-xs text-slate-500">{t('login_code_help')}</p>
          </div>}

          <div className="flex items-center">
            <input
              id="remember-me"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded cursor-pointer"
            />
            <label htmlFor="remember-me" className="ml-2 block text-sm text-slate-600 cursor-pointer select-none">
              {t("remember_me")}
            </label>
          </div>

          <button 
            type="submit" 
            disabled={loading}
            className="flex items-center justify-center gap-2 w-full bg-indigo-600 text-white py-3 rounded-xl hover:bg-blue-700 hover:shadow-lg active:scale-[0.98] transition-all duration-200 font-bold shadow-md shadow-blue-200/50 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {loading ? "" + t("checking") : t("log_in_btn")}{!loading && <ArrowRight size={17}/>}
          </button>
        </form>
        <AccountRecovery/>
        
        <div className="mt-6 text-center">
            <p role="status" className="mb-2 flex items-center justify-center gap-2 text-xs text-slate-600">
              <span className={'size-2 rounded-full '+(offline?'bg-amber-500':mode?'bg-emerald-500':'bg-slate-300')}/>
              {offline?t('login_unreachable'):mode?t('login_connected'):t('checking')}
            </p>
            <p className="text-[10px] text-slate-400">
                {t("system_footer")}
            </p>
        </div>
      </div>
    </div>
  );
}

// 2. Exportăm componenta principală care folosește Suspense
// Aceasta rezolvă eroarea de build pe Vercel
export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-400 font-bold">Se încarcă…</div>}>
      <LoginContent />
    </Suspense>
  );
}
