"use client";
import { FeatureGate } from '@/context/AppFeaturesProvider';
import type { ComponentProps } from 'react';

import { useEffect, useState } from "react";
import { FolderOpen } from "lucide-react";
import pb from "@/lib/pocketbase";
import ServerFolderBrowser from "@/components/ServerFolderBrowser";
import OpenExplorerButton from "@/components/OpenExplorerButton";
import { configuredServerRoot, DEFAULT_PRINT_RECENT_DAYS, printBrowseRecentDays, serverRootStorageKey, type ServerFilePurpose } from "@/lib/serverPaths";

async function getServerRoot(purpose: ServerFilePurpose) {
  const result = await pb.collection("app_settings").getList(1, 1, { fields: "nas_path,comenzi_defaults", requestKey: null });
  return configuredServerRoot(result.items[0] || {}, purpose);
}

function ServerPathBrowseButtonContent({ value, onSelect, disabled, label = "Browse", directoriesOnly = false, configureRoot = false, purpose = "production" }: {
  value: string; onSelect: (path: string) => void; disabled?: boolean; label?: string; directoriesOnly?: boolean; configureRoot?: boolean; purpose?: ServerFilePurpose;
}) {
  const [open, setOpen] = useState(false);
  const [recentDays, setRecentDays] = useState(DEFAULT_PRINT_RECENT_DAYS);
  useEffect(() => {
    if (!open || purpose !== "print") return;
    let canceled = false;
    pb.collection("app_settings").getList(1, 1, {fields: "comenzi_defaults", requestKey: null})
      .then((result) => { if (!canceled) setRecentDays(printBrowseRecentDays(result.items[0])); }).catch(() => {});
    return () => { canceled = true; };
  }, [open, purpose]);
  return <>
    <OpenExplorerButton value={value} />
    <button type="button" disabled={disabled} title={label} aria-label={label} onClick={() => setOpen(true)}
      className="inline-flex shrink-0 items-center gap-1 border border-indigo-200 bg-white px-2 py-1.5 text-xs text-indigo-700 disabled:opacity-40"><FolderOpen size={15} />{configureRoot ? "Configurează Browse" : "Browse"}</button>
    {open && <ServerFolderBrowser storageKey={serverRootStorageKey(`calendar-server-root-${pb.authStore.record?.id || "default"}`, purpose)} currentPath={value} getServerRoot={() => getServerRoot(purpose)}
      deferIndexing={purpose === "print" && !configureRoot} recentDays={purpose === "print" && !configureRoot ? recentDays : 0} directoriesOnly={directoriesOnly} configureRoot={configureRoot} onSelect={onSelect} onClose={() => setOpen(false)} />}
  </>;
}

export default function ServerPathBrowseButton(props: ComponentProps<typeof ServerPathBrowseButtonContent>) {
  return <FeatureGate id="folderBrowser"><ServerPathBrowseButtonContent {...props} /></FeatureGate>;
}
