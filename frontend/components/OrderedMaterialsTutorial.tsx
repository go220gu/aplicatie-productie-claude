"use client";
import {useMemo} from 'react';
import {useAuth} from '@/context/AuthProvider';
import {useAppFeature} from '@/context/AppFeaturesProvider';
import {orderedMaterialsTour} from '@/lib/guidedTours';
import TutorialLauncher from './TutorialLauncher';

type Props={embedded:boolean;ready:boolean;canReceive:boolean;canInvoice:boolean;showIgnored:boolean};
export default function OrderedMaterialsTutorial({embedded,ready,canReceive,canInvoice,showIgnored}:Props){
  const {user}=useAuth(),enabled=useAppFeature('guidedTutorials');
  const tour=useMemo(()=>orderedMaterialsTour({canReceive,canInvoice,showIgnored}),[canReceive,canInvoice,showIgnored]);
  return <TutorialLauncher tour={tour} userId={String(user?.id||'')} enabled={enabled&&ready} autoOffer={embedded} allowParentDialog={!embedded}/>;
}
