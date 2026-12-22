"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {useUiCustomization} from '@/context/UiCustomizationProvider';
import {calendarTour} from '@/lib/guidedTours';
import {shortcutLabel} from '@/lib/uiCustomization';
import TutorialLauncher from './TutorialLauncher';
export function CalendarTutorialAnchor(){
  return useAppFeature('guidedTutorials')?<span data-calendar-tutorial-anchor className="inline-flex h-7 w-7 shrink-0"/>:null;
}
export default function CalendarTutorial({readOnly}:{readOnly:boolean}){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials'),{preferences}=useUiCustomization();
  const search=preferences.shortcuts.search||'';
  const tour=useMemo(()=>calendarTour({readOnly,searchShortcut:search?shortcutLabel(search):''}),[readOnly,search]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled} anchorSelector="[data-calendar-tutorial-anchor]"/>;
}
