"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {useUiCustomization} from '@/context/UiCustomizationProvider';
import {ordersTour} from '@/lib/guidedTours';
import {shortcutLabel} from '@/lib/uiCustomization';
import TutorialLauncher from './TutorialLauncher';
type Props={embedded:boolean;readOnly:boolean;canOpenContext:boolean;history:boolean;filtersHidden:boolean;canSchedule:boolean};
export default function OrdersTutorial({embedded,readOnly,canOpenContext,history,filtersHidden,canSchedule}:Props){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials'),articlePreview=useAppFeature('orderArticlePreview'),{preferences}=useUiCustomization();
  const search=preferences.shortcuts.search||'';
  const tour=useMemo(()=>ordersTour({embedded,readOnly,canOpenContext,history,filtersHidden,canSchedule,articlePreview,searchShortcut:search?shortcutLabel(search):''}),[embedded,readOnly,canOpenContext,history,filtersHidden,canSchedule,articlePreview,search]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled} autoOffer={!embedded}/>;
}
