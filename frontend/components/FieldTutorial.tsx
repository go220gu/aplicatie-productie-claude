"use client";
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {fieldTours,type FieldGuide} from '@/lib/fieldTours';
import TutorialLauncher from './TutorialLauncher';

export default function FieldTutorial({guide}:{guide:FieldGuide}) {
  const {user}=useAuth();
  const enabled=useAppFeature('guidedTutorials');
  const dialog=guide==='surveyForm'||guide==='surveyPhoto';
  return <TutorialLauncher key={guide} tour={fieldTours[guide]} userId={user?.id || ''}
    enabled={enabled} autoOffer={!dialog} allowParentDialog={dialog}/>;
}
