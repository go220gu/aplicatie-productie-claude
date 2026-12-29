"use client";
import { useAuth } from '@/context/AuthProvider';
import { useAppFeature } from '@/context/AppFeaturesProvider';
import { pageTours, type GhidPaginaId } from '@/lib/pageTours';
import TutorialLauncher from './TutorialLauncher';

/** Semnul „?” de lângă titlul paginii. */
export default function GhidPagina({ id }: { id: GhidPaginaId }) {
  const { user } = useAuth(), pornit = useAppFeature('guidedTutorials');
  return <TutorialLauncher key={id} tour={pageTours[id]} userId={String(user?.id || '')} enabled={pornit}/>;
}
