"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {orderSheetTour} from '@/lib/guidedTours';
import TutorialLauncher from './TutorialLauncher';

export default function OrderSheetTutorial({newOrder,readOnly,surveyOrder}:{newOrder:boolean;readOnly:boolean;surveyOrder:boolean}){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials');
  const tour=useMemo(()=>orderSheetTour({newOrder,readOnly,surveyOrder}),[newOrder,readOnly,surveyOrder]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled}/>;
}
