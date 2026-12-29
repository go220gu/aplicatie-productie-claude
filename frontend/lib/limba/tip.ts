import type { ElementType } from 'react';
import Link from 'next/link';
import Image from 'next/image';
// Legăturile și imaginile din Next ajung pe ecran fără să mai treacă prin fabrica aceasta.
export const tip = (t: ElementType) => t === (Link as unknown) ? 'a' : t === (Image as unknown) ? 'img' : t;
