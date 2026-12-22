"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {warehouseTour} from '@/lib/guidedTours';
import TutorialLauncher from './TutorialLauncher';

export default function WarehouseTutorial({readOnly,editing,ready}:{readOnly:boolean;editing:boolean;ready:boolean}){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials');
  const tour=useMemo(()=>warehouseTour({readOnly,editing}),[readOnly,editing]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled&&ready}/>;
}
