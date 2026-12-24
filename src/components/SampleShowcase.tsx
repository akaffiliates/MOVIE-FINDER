import { ArrowUpRight } from 'lucide-react';

interface SampleItem {
  id: string;
  image: string;
  alt: string;
  category: string;
  label: string;
  clue: string;
}

const SAMPLES: SampleItem[] = [
  {
    id: 'noir-alley',
    image: '/src/assets/images/sample_noir_rain_1798084632553.jpg',
    alt: 'Detective standing under rain in a dimly lit alley',
    category: 'Neo-Noir Thriller',
    label: 'Rainy night rooftop & neon detective chase',
    clue: 'Hollywood neo-noir sci-fi film scene where a replicant hunter walks through rain-soaked streets with glowing billboards and confronts an old suspect in a dark trench coat.',
  },
  {
    id: 'desert-epic',
    image: '/src/assets/images/sample_desert_epic_1798084633606.jpg',
    alt: 'Solitary cloaked figure crossing vast desert dunes at dusk',
    category: 'Sci-Fi Epic',
    label: 'Walking across monumental desert dunes at dusk',
    clue: 'Epic sci-fi movie scene where a young noble heir wears a desert survival suit and crosses massive sand dunes with his mother at sunset while avoiding giant underground creatures.',
  },
  {
    id: 'night-train',
    image: '/src/assets/images/sample_drama_train_1798084635049.jpg',
    alt: 'Woman looking out a rain-streaked vintage train window at night',
    category: 'Romantic Drama',
    label: 'Two strangers meeting on an overnight European train',
    clue: 'Classic romantic drama where two young strangers meet on a Eurail train heading toward Vienna and decide to get off together to spend one night walking through the city.',
  },
];

interface SampleShowcaseProps {
  disabled: boolean;
  onRunSample: (clue: string, label: string) => void;
}

export function SampleShowcase({ disabled, onRunSample }: SampleShowcaseProps) {
  return (
    <section id="examples" className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16 sm:py-20 border-t border-white/[0.08]">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F4F2]">
            Try a sample scene lookup
          </h2>
          <p className="mt-2 max-w-xl text-sm text-[#9B9BA3]">
            Select any scene below to run a live search with exact timestamps, cast details, and streaming availability.
          </p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
        {SAMPLES.map((sample) => (
          <button
            key={sample.id}
            type="button"
            disabled={disabled}
            onClick={() => onRunSample(sample.clue, sample.label)}
            className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#131316] text-left transition-colors hover:border-[#F5A623]/50 disabled:opacity-60 cursor-pointer"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-[#0A0A0B]">
              <img
                src={sample.image}
                alt={sample.alt}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              />
            </div>
            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <p className="text-xs text-[#9B9BA3]">{sample.category}</p>
                <h3 className="mt-1.5 font-display text-lg font-semibold leading-snug text-[#F4F4F2] group-hover:text-[#F5A623] transition-colors">
                  {sample.label}
                </h3>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs font-medium text-[#C8C8CE]">
                <span>Identify this scene</span>
                <ArrowUpRight className="h-4 w-4 text-[#F5A623]" />
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
