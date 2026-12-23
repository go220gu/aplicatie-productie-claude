"use client";

import PreviewImage from 'next/image';
import { useState, useEffect, Suspense } from "react";
import pb from "@/lib/pocketbase";
import { useRouter, useSearchParams } from "next/navigation";
import { useLanguage } from "@/context/LanguageContext";
import { Eye, EyeOff } from "lucide-react";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useLanguage();
  
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [appLogo, setAppLogo] = useState<string | null>(null);
  
  // Datele din formular
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);

  // Încărcăm Logo-ul
  useEffect(() => {
    const fetchLogo = async () => {
        try {
            const list = await pb.collection('app_settings').getList(1, 1, { requestKey: null });
            if (list.items.length > 0 && list.items[0].logo) {
                const url = pb.files.getUrl(list.items[0], list.items[0].logo);
                setAppLogo(url);
            }
        } catch {}
    };
    fetchLogo();
  }, []);

 const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      // 2. Autentificare în PocketBase
      const authData = await pb.collection("users").authWithPassword(email, password);

      // 3. Salvare preferință "Ține-mă minte" pentru a o folosi la fiecare actualizare cookie (inclusiv pe mobil)
      if (typeof window !== "undefined") {
        localStorage.setItem("pb_remember_me", rememberMe ? "1" : "0");
      }

      // 4. Setare cookie cu sau fără Max-Age (session vs persistent)
      const cookieString = pb.authStore.exportToCookie({ httpOnly: false });
      const isSecure = typeof window !== "undefined" && window.location?.protocol === "https:";
      const cookieOpts = `Path=/; SameSite=Lax${isSecure ? "; Secure" : ""}`;
      if (rememberMe) {
        document.cookie = `${cookieString}; Max-Age=31536000; ${cookieOpts}`;
      } else {
        document.cookie = `${cookieString}; ${cookieOpts}`;
      }

      // 5. Redirect: pagina de start a userului dacă e setată și validă, altfel returnUrl sau /
      const ALLOWED_HOME_ROUTES = ['/', '/comenzi', '/calendar', '/productie', '/magazie', '/clienti', '/operator', '/hala', '/pontaj'];
      const userHome = authData?.record?.home_page;
      // The reporting shortcut must resume its one-tap flow after authentication.
      const reportReturn = searchParams.get('returnUrl') || '';
      const target = /^(?:\/semnaleaza(?:\/[a-z0-9]{15})?|\/relevee)$/.test(reportReturn) ? reportReturn : (userHome && ALLOWED_HOME_ROUTES.includes(userHome))
        ? userHome
        : (searchParams.get('returnUrl') || '/');
      router.push(target);
      router.refresh(); 

    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setError(msg.includes("Failed to authenticate") || (typeof err === "object" && err !== null && "status" in err && err.status === 400) ? t("login_error_bad_credentials") : (msg || t("login_error_bad_credentials")));
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="ui-login-canvas min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100/80 p-4">
      <div className="ui-login-card bg-white p-8 rounded-2xl shadow-elevated max-w-sm w-full border border-slate-200/80 transition-shadow duration-300 hover:shadow-xl">
        
        <div className="text-center mb-8 flex flex-col items-center">
          {appLogo ? (
              <PreviewImage unoptimized width={1024} height={768} loading="eager"
                src={appLogo} 
                alt="Logo App" 
                className="h-20 w-auto object-contain mb-4" 
              />
          ) : (
              <div className="text-4xl mb-2">🏭</div>
          )}
          
          <h1 className="text-2xl font-bold text-slate-800">{t("login_title")}</h1>
          <p className="text-slate-400 text-xs mt-1 uppercase tracking-wide font-bold">{t("login_subtitle")}</p>
        </div>

        {error && (
          <div className="bg-red-50 text-red-600 p-3 rounded-md text-sm mb-6 border border-red-200 text-center font-medium animate-pulse">
            ⚠️ {error}
          </div>
        )}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1 ml-1">{t("email")}</label>
            <input 
              type="email" 
              required
              className="w-full p-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none transition-all duration-200 bg-slate-50/80 focus:bg-white"
              placeholder={t("email_placeholder")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1 ml-1">{t("password")}</label>
            <div className="relative">
              <input 
                type={showPassword ? "text" : "password"}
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
            className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 hover:shadow-lg active:scale-[0.98] transition-all duration-200 font-bold shadow-md shadow-blue-200/50 disabled:opacity-70 disabled:cursor-not-allowed"
          >
            {loading ? "⏳ " + t("checking") : t("log_in_btn")}
          </button>
        </form>
        
        <div className="mt-6 text-center">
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
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-400 font-bold">Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}
