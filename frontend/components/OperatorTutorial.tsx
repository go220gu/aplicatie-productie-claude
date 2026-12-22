"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {operatorTour} from '@/lib/guidedTours';
import TutorialLauncher from './TutorialLauncher';

export default function OperatorTutorial({machineLocked,hasMachine,dependenciesEnabled}:{machineLocked:boolean;hasMachine:boolean;dependenciesEnabled:boolean}){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials'),milestonesEnabled=useAppFeature('progressMilestones');
  const tour=useMemo(()=>operatorTour({machineLocked,hasMachine,dependenciesEnabled,milestonesEnabled}),[machineLocked,hasMachine,dependenciesEnabled,milestonesEnabled]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled}/>;
}
