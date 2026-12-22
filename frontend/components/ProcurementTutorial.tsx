"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {procurementTour} from '@/lib/guidedTours';
import TutorialLauncher from './TutorialLauncher';

type Props={readOnly:boolean;expanded:boolean;orderedEnabled:boolean;receiptsEnabled:boolean;canOpenContext:boolean;ready:boolean};
export default function ProcurementTutorial({readOnly,expanded,orderedEnabled,receiptsEnabled,canOpenContext,ready}:Props){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials');
  const tour=useMemo(()=>procurementTour({readOnly,expanded,orderedEnabled,receiptsEnabled,canOpenContext}),[readOnly,expanded,orderedEnabled,receiptsEnabled,canOpenContext]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled&&ready}/>;
}
