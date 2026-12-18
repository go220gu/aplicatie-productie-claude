"use client";
import React from 'react';
import Sidebar from "@/components/Sidebar";
import { useLanguage } from "@/context/LanguageContext";

export default function BackupPage() {
  const { t } = useLanguage();
  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar />
      <main className="w-full md:ml-64 p-8 transition-all duration-300 pt-20">
        <h1 className="text-2xl font-bold text-slate-800 mb-6">{t('backup_restore')}</h1>
        
        <div className="bg-white p-8 rounded-xl shadow-sm border border-slate-200 text-center max-w-2xl mx-auto">
          <div className="text-6xl mb-4">💾</div>
          <h2 className="text-xl font-bold text-slate-700 mb-2">{t('admin_backup')}</h2>
          <p className="text-slate-500 mb-6">
            {t('backup_description')}
          </p>
          
          <a 
            href="http://127.0.0.1:8090/_/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="inline-block bg-slate-800 text-white px-6 py-3 rounded-lg font-bold hover:bg-slate-700 transition shadow-lg hover:shadow-xl transform hover:-translate-y-1"
          >
            {t('go_admin_panel')}
          </a>
        </div>
      </main>
    </div>
  );
}